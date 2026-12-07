// SPDX-License-Identifier: Apache-2.0
//! Cross-platform `wgpu` 24 renderer targeting WebGPU + WebGL2 (WASM) and Vulkan/Metal/DX12 (native).

use bytemuck::{Pod, Zeroable};
use glam::Mat4;
use wgpu::util::DeviceExt;

use crate::anatomy::AnatomyRegion;
use crate::camera::OrbitCamera;
use crate::glb::{build_ground_disc, AnatomyMesh, Vertex};
use crate::picking::pick_mesh;

const SHADER_WGSL: &str = include_str!("shaders/studio_anatomy.wgsl");

#[repr(C)]
#[derive(Copy, Clone, Debug, Pod, Zeroable)]
struct StudioUniforms {
    view_proj: [[f32; 4]; 4],
    model: [[f32; 4]; 4],
    camera_pos: [f32; 4],
    params0: [f32; 4],
    slice_plane: [f32; 4],
    base_color: [f32; 4],
}

pub struct GullRenderer<'window> {
    surface: wgpu::Surface<'window>,
    device: wgpu::Device,
    queue: wgpu::Queue,
    config: wgpu::SurfaceConfiguration,
    is_srgb_surface: bool,
    backend_label: String,

    pipeline: wgpu::RenderPipeline,
    uniform_buffer: wgpu::Buffer,
    bind_group: wgpu::BindGroup,

    body_vbuf: wgpu::Buffer,
    body_ibuf: wgpu::Buffer,
    body_index_count: u32,

    disc_vbuf: wgpu::Buffer,
    disc_ibuf: wgpu::Buffer,
    disc_index_count: u32,

    depth_view: wgpu::TextureView,

    pub mesh: AnatomyMesh,
    pub camera: OrbitCamera,
    pub mode: f32,
    pub selected_region: AnatomyRegion,
    pub is_dark_theme: bool,
    pub high_contrast: bool,
    pub auto_spin: bool,
    pub reduced_motion: bool,
    pub model_yaw: f32,
    pub elapsed_sec: f32,
    pub slice_plane: [f32; 4],
    pub clay_rgb: [f32; 3],
}

impl<'window> GullRenderer<'window> {
    pub async fn init_with_surface(
        instance: wgpu::Instance,
        surface: wgpu::Surface<'window>,
        width: u32,
        height: u32,
        mesh: AnatomyMesh,
        is_dark_theme: bool,
    ) -> Result<Self, String> {
        let adapter = match instance
            .request_adapter(&wgpu::RequestAdapterOptions {
                power_preference: wgpu::PowerPreference::HighPerformance,
                compatible_surface: Some(&surface),
                force_fallback_adapter: false,
            })
            .await
        {
            Some(a) => a,
            None => instance
                .request_adapter(&wgpu::RequestAdapterOptions {
                    power_preference: wgpu::PowerPreference::LowPower,
                    compatible_surface: Some(&surface),
                    force_fallback_adapter: true,
                })
                .await
                .ok_or_else(|| "No compatible WebGPU/WebGL2/GPU adapter available".to_string())?,
        };

        Self::init_with_adapter_and_surface(adapter, surface, width, height, mesh, is_dark_theme)
            .await
    }

    pub async fn init_with_adapter_and_surface(
        adapter: wgpu::Adapter,
        surface: wgpu::Surface<'window>,
        width: u32,
        height: u32,
        mesh: AnatomyMesh,
        is_dark_theme: bool,
    ) -> Result<Self, String> {

        let backend_info = adapter.get_info();
        let backend_label = format!("wgpu-{:?}", backend_info.backend).to_lowercase();

        let limits = adapter.limits();
        let (device, queue) = adapter
            .request_device(
                &wgpu::DeviceDescriptor {
                    label: Some("PocketGull_wgpu_Device"),
                    required_features: wgpu::Features::empty(),
                    required_limits: limits,
                    memory_hints: wgpu::MemoryHints::MemoryUsage,
                },
                None,
            )
            .await
            .map_err(|e| format!("Failed to request GPU device: {e}"))?;

        let caps = surface.get_capabilities(&adapter);
        let format = caps
            .formats
            .iter()
            .copied()
            .find(|f| f.is_srgb())
            .unwrap_or(caps.formats[0]);
        let is_srgb_surface = format.is_srgb();

        let alpha_mode = if caps
            .alpha_modes
            .contains(&wgpu::CompositeAlphaMode::PreMultiplied)
        {
            wgpu::CompositeAlphaMode::PreMultiplied
        } else {
            caps.alpha_modes[0]
        };

        let w = width.max(1);
        let h = height.max(1);

        let config = wgpu::SurfaceConfiguration {
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
            format,
            width: w,
            height: h,
            present_mode: wgpu::PresentMode::Fifo,
            alpha_mode,
            view_formats: vec![],
            desired_maximum_frame_latency: 2,
        };
        surface.configure(&device, &config);

        let shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("StudioAnatomy_WGSL"),
            source: wgpu::ShaderSource::Wgsl(SHADER_WGSL.into()),
        });

        let initial_uniforms = StudioUniforms {
            view_proj: Mat4::IDENTITY.to_cols_array_2d(),
            model: Mat4::IDENTITY.to_cols_array_2d(),
            camera_pos: [0.0, 1.0, 4.0, 0.0],
            params0: [0.0, 0.0, if is_dark_theme { 1.0 } else { 0.0 }, 0.0],
            slice_plane: [0.0, 0.0, 0.0, 0.0],
            base_color: [0.80, 0.72, 0.65, if is_srgb_surface { 0.0 } else { 1.0 }],
        };

        let uniform_buffer = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("StudioUniforms"),
            contents: bytemuck::bytes_of(&initial_uniforms),
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
        });

        let bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("StudioBindGroupLayout"),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                ty: wgpu::BindingType::Buffer {
                    ty: wgpu::BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            }],
        });

        let bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("StudioBindGroup"),
            layout: &bind_group_layout,
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: uniform_buffer.as_entire_binding(),
            }],
        });

        let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("StudioPipelineLayout"),
            bind_group_layouts: &[&bind_group_layout],
            push_constant_ranges: &[],
        });

        let pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("StudioAnatomyPipeline"),
            layout: Some(&pipeline_layout),
            vertex: wgpu::VertexState {
                module: &shader,
                entry_point: Some("vs_main"),
                buffers: &[Vertex::desc()],
                compilation_options: wgpu::PipelineCompilationOptions::default(),
            },
            fragment: Some(wgpu::FragmentState {
                module: &shader,
                entry_point: Some("fs_main"),
                targets: &[Some(wgpu::ColorTargetState {
                    format,
                    blend: Some(wgpu::BlendState::PREMULTIPLIED_ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: wgpu::PipelineCompilationOptions::default(),
            }),
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                strip_index_format: None,
                front_face: wgpu::FrontFace::Ccw,
                cull_mode: None,
                polygon_mode: wgpu::PolygonMode::Fill,
                unclipped_depth: false,
                conservative: false,
            },
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: true,
                depth_compare: wgpu::CompareFunction::Less,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let body_vbuf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("BodyVertexBuffer"),
            contents: bytemuck::cast_slice(&mesh.vertices),
            usage: wgpu::BufferUsages::VERTEX,
        });
        let body_ibuf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("BodyIndexBuffer"),
            contents: bytemuck::cast_slice(&mesh.indices),
            usage: wgpu::BufferUsages::INDEX,
        });
        let body_index_count = mesh.indices.len() as u32;

        let (disc_verts, disc_idxs) = build_ground_disc(0.56, -0.336, 40);
        let disc_vbuf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("GroundDiscVertexBuffer"),
            contents: bytemuck::cast_slice(&disc_verts),
            usage: wgpu::BufferUsages::VERTEX,
        });
        let disc_ibuf = device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("GroundDiscIndexBuffer"),
            contents: bytemuck::cast_slice(&disc_idxs),
            usage: wgpu::BufferUsages::INDEX,
        });
        let disc_index_count = disc_idxs.len() as u32;

        let depth_view = create_depth_view(&device, w, h);

        Ok(Self {
            surface,
            device,
            queue,
            config,
            is_srgb_surface,
            backend_label,
            pipeline,
            uniform_buffer,
            bind_group,
            body_vbuf,
            body_ibuf,
            body_index_count,
            disc_vbuf,
            disc_ibuf,
            disc_index_count,
            depth_view,
            mesh,
            camera: OrbitCamera::default(),
            mode: 0.0,
            selected_region: AnatomyRegion::None,
            is_dark_theme,
            high_contrast: false,
            auto_spin: false,
            reduced_motion: false,
            model_yaw: 0.0,
            elapsed_sec: 0.0,
            slice_plane: [0.0, 0.0, 0.0, 0.0],
            clay_rgb: [0.74, 0.67, 0.61],
        })
    }

    pub fn backend_name(&self) -> &str {
        &self.backend_label
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        if width == 0 || height == 0 {
            return;
        }
        if self.config.width == width && self.config.height == height {
            return;
        }
        self.config.width = width;
        self.config.height = height;
        self.surface.configure(&self.device, &self.config);
        self.depth_view = create_depth_view(&self.device, width, height);
    }

    pub fn set_mode_name(&mut self, mode: &str) {
        self.mode = match mode {
            "vesalian_woodcut" | "ecorche" => 1.0,
            "woodcut" => 2.0,
            "ghost" => 3.0,
            "biomechanical_strain" | "heatmap" | "organs" | "fluid_dynamics" | "nutrigenomics" => 4.0,
            _ => 0.0, // default matte studio clay/alabaster surface
        };
    }

    pub fn set_slice_plane(&mut self, axis: &str, depth_mm: f32, inverted: bool) {
        let sign = if inverted { -1.0 } else { 1.0 };
        let norm_d = (depth_mm / 100.0).clamp(-1.0, 1.0);
        self.slice_plane = match axis {
            "axial" => [0.0, sign, 0.0, sign * (0.84 + norm_d * 1.15)],
            "coronal" => [0.0, 0.0, sign, sign * (norm_d * 0.30)],
            "sagittal" => [sign, 0.0, 0.0, sign * (norm_d * 0.55)],
            _ => [0.0, 0.0, 0.0, 0.0],
        };
    }

    pub fn pick_ndc(&self, ndc_x: f32, ndc_y: f32) -> Option<&'static str> {
        let aspect = self.config.width as f32 / (self.config.height.max(1) as f32);
        let (origin, dir) = self.camera.screen_to_ray(ndc_x, ndc_y, aspect);
        pick_mesh(&self.mesh, origin, dir, self.model_yaw).map(|hit| hit.region.as_part_id())
    }

    pub fn render_frame(&mut self, dt_sec: f32) -> Result<(), String> {
        let dt = dt_sec.clamp(0.0, 0.1);
        self.elapsed_sec += dt;
        self.camera.step(dt, self.reduced_motion);

        if self.auto_spin && !self.reduced_motion {
            self.model_yaw = (self.model_yaw + dt * 0.55) % std::f32::consts::TAU;
        }

        let aspect = self.config.width as f32 / (self.config.height.max(1) as f32);
        let view_proj = self.camera.view_proj(aspect);
        let model = Mat4::from_rotation_y(self.model_yaw);
        let eye = self.camera.eye_position();

        let uniforms = StudioUniforms {
            view_proj: view_proj.to_cols_array_2d(),
            model: model.to_cols_array_2d(),
            camera_pos: [eye.x, eye.y, eye.z, self.elapsed_sec],
            params0: [
                self.mode,
                self.selected_region.as_u32() as f32,
                if self.is_dark_theme { 1.0 } else { 0.0 },
                if self.high_contrast { 1.0 } else { 0.0 },
            ],
            slice_plane: self.slice_plane,
            base_color: [
                self.clay_rgb[0],
                self.clay_rgb[1],
                self.clay_rgb[2],
                if self.is_srgb_surface { 0.0 } else { 1.0 },
            ],
        };
        self.queue
            .write_buffer(&self.uniform_buffer, 0, bytemuck::bytes_of(&uniforms));

        let output = match self.surface.get_current_texture() {
            Ok(frame) => frame,
            Err(wgpu::SurfaceError::Lost | wgpu::SurfaceError::Outdated) => {
                self.surface.configure(&self.device, &self.config);
                return Ok(());
            }
            Err(wgpu::SurfaceError::Timeout) => return Ok(()),
            Err(e) => return Err(format!("Surface acquisition error: {e}")),
        };

        let view = output
            .texture
            .create_view(&wgpu::TextureViewDescriptor::default());

        let mut encoder = self
            .device
            .create_command_encoder(&wgpu::CommandEncoderDescriptor {
                label: Some("StudioAnatomyEncoder"),
            });

        let clear_color = if self.config.alpha_mode == wgpu::CompositeAlphaMode::PreMultiplied {
            wgpu::Color::TRANSPARENT
        } else if self.is_dark_theme {
            if self.is_srgb_surface {
                wgpu::Color { r: 0.0056, g: 0.0060, b: 0.0074, a: 1.0 }
            } else {
                wgpu::Color { r: 0.067, g: 0.071, b: 0.082, a: 1.0 }
            }
        } else if self.is_srgb_surface {
            wgpu::Color { r: 0.905, g: 0.892, b: 0.865, a: 1.0 }
        } else {
            wgpu::Color { r: 0.957, g: 0.949, b: 0.933, a: 1.0 }
        };

        {
            let mut rpass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("StudioAnatomyPass"),
                color_attachments: &[Some(wgpu::RenderPassColorAttachment {
                    view: &view,
                    resolve_target: None,
                    ops: wgpu::Operations {
                        load: wgpu::LoadOp::Clear(clear_color),
                        store: wgpu::StoreOp::Store,
                    },
                })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.depth_view,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0),
                        store: wgpu::StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                occlusion_query_set: None,
                timestamp_writes: None,
            });

            rpass.set_pipeline(&self.pipeline);
            rpass.set_bind_group(0, &self.bind_group, &[]);

            // 1. Studio Ground Pedestal Contact Shadow Disc
            rpass.set_vertex_buffer(0, self.disc_vbuf.slice(..));
            rpass.set_index_buffer(self.disc_ibuf.slice(..), wgpu::IndexFormat::Uint32);
            rpass.draw_indexed(0..self.disc_index_count, 0, 0..1);

            // 2. Continuous Sculpted CC0 Human Anatomy Mesh
            rpass.set_vertex_buffer(0, self.body_vbuf.slice(..));
            rpass.set_index_buffer(self.body_ibuf.slice(..), wgpu::IndexFormat::Uint32);
            rpass.draw_indexed(0..self.body_index_count, 0, 0..1);
        }

        self.queue.submit(std::iter::once(encoder.finish()));
        output.present();
        Ok(())
    }
}

fn create_depth_view(device: &wgpu::Device, width: u32, height: u32) -> wgpu::TextureView {
    let tex = device.create_texture(&wgpu::TextureDescriptor {
        label: Some("StudioDepthTexture"),
        size: wgpu::Extent3d {
            width: width.max(1),
            height: height.max(1),
            depth_or_array_layers: 1,
        },
        mip_level_count: 1,
        sample_count: 1,
        dimension: wgpu::TextureDimension::D2,
        format: wgpu::TextureFormat::Depth32Float,
        usage: wgpu::TextureUsages::RENDER_ATTACHMENT,
        view_formats: &[],
    });
    tex.create_view(&wgpu::TextureViewDescriptor::default())
}
