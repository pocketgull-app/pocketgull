// SPDX-License-Identifier: Apache-2.0
//! PocketGull `gull-render-rs` — Pure Rust + `wgpu` + WGSL Anatomical 3D Renderer.
//!
//! Compiles to both native Rust (`rlib`, for Tauri/Desktop/Mobile) and WebAssembly (`cdylib`,
//! targeting WebGPU with automatic WebGL2 fallback) with zero Three.js or JS math dependencies.

pub mod anatomy;
pub mod camera;
pub mod glb;
pub mod picking;
pub mod renderer;

pub use anatomy::{classify_point, AnatomyRegion};
pub use camera::OrbitCamera;
pub use glb::{AnatomyMesh, Vertex};
pub use picking::{pick_mesh, PickHit};
pub use renderer::GullRenderer;

#[cfg(target_arch = "wasm32")]
mod wasm_api {
    use wasm_bindgen::prelude::*;
    use web_sys::HtmlCanvasElement;

    use crate::anatomy::AnatomyRegion;
    use crate::glb::AnatomyMesh;
    use crate::renderer::GullRenderer;

    #[wasm_bindgen]
    pub struct GullWasmViewer {
        renderer: GullRenderer<'static>,
    }

    #[wasm_bindgen]
    impl GullWasmViewer {
        /// Initializes a `wgpu` WebGPU/WebGL2 renderer bound directly to an HTML `<canvas>`
        /// from raw `.glb` binary bytes.
        pub async fn create(
            canvas: HtmlCanvasElement,
            glb_bytes: &[u8],
            is_dark_theme: bool,
        ) -> Result<GullWasmViewer, JsValue> {
            let mesh = AnatomyMesh::from_glb_bytes(glb_bytes)
                .map_err(|e| JsValue::from_str(&e))?;

            let width = canvas.width().max(1);
            let height = canvas.height().max(1);

            // Probe WebGPU adapter BEFORE binding any context to the <canvas>.
            // If navigator.gpu exists but returns null (e.g. headless Chromium, Linux, older mobile),
            // leaving the canvas untouched lets us cleanly initialize wgpu's WebGL2 (GL) backend.
            let has_navigator_gpu = js_sys::Reflect::get(&js_sys::global(), &JsValue::from_str("navigator"))
                .ok()
                .and_then(|nav| js_sys::Reflect::get(&nav, &JsValue::from_str("gpu")).ok())
                .map(|gpu| !gpu.is_undefined() && !gpu.is_null())
                .unwrap_or(false);

            if has_navigator_gpu {
                let gpu_instance = wgpu::Instance::new(&wgpu::InstanceDescriptor {
                    backends: wgpu::Backends::BROWSER_WEBGPU,
                    ..Default::default()
                });
                if let Some(adapter) = gpu_instance
                    .request_adapter(&wgpu::RequestAdapterOptions {
                        power_preference: wgpu::PowerPreference::HighPerformance,
                        compatible_surface: None,
                        force_fallback_adapter: false,
                    })
                    .await
                {
                    if let Ok(surface) = gpu_instance.create_surface(wgpu::SurfaceTarget::Canvas(canvas.clone())) {
                        if let Ok(renderer) = GullRenderer::init_with_adapter_and_surface(
                            adapter,
                            surface,
                            width,
                            height,
                            mesh.clone(),
                            is_dark_theme,
                        )
                        .await
                        {
                            return Ok(GullWasmViewer { renderer });
                        }
                    }
                }
            }

            // Universal WebGL2 backend via wgpu + Naga GLSL ES 3.00 transpilation
            let gl_instance = wgpu::Instance::new(&wgpu::InstanceDescriptor {
                backends: wgpu::Backends::GL,
                ..Default::default()
            });

            let surface = gl_instance
                .create_surface(wgpu::SurfaceTarget::Canvas(canvas))
                .map_err(|e| JsValue::from_str(&format!("Failed to create wgpu WebGL2 surface: {e}")))?;

            let renderer = GullRenderer::init_with_surface(
                gl_instance,
                surface,
                width,
                height,
                mesh,
                is_dark_theme,
            )
            .await
            .map_err(|e| JsValue::from_str(&e))?;

            Ok(GullWasmViewer { renderer })
        }

        pub fn backend_name(&self) -> String {
            self.renderer.backend_name().to_string()
        }

        pub fn vertex_count(&self) -> u32 {
            self.renderer.mesh.vertices.len() as u32
        }

        pub fn triangle_count(&self) -> u32 {
            (self.renderer.mesh.indices.len() / 3) as u32
        }

        pub fn resize(&mut self, width: u32, height: u32) {
            self.renderer.resize(width, height);
        }

        pub fn orbit(&mut self, dx: f32, dy: f32) {
            self.renderer.camera.orbit(dx, dy);
        }

        pub fn zoom(&mut self, delta: f32) {
            self.renderer.camera.zoom(delta);
        }

        pub fn set_camera_preset(&mut self, preset: &str) {
            self.renderer.camera.set_preset(preset);
        }

        pub fn reset_camera(&mut self) {
            self.renderer.model_yaw = 0.0;
            self.renderer.camera.reset();
        }

        pub fn set_mode(&mut self, mode: &str) {
            self.renderer.set_mode_name(mode);
        }

        pub fn set_theme(&mut self, is_dark: bool) {
            self.renderer.is_dark_theme = is_dark;
        }

        pub fn set_high_contrast(&mut self, enabled: bool) {
            self.renderer.high_contrast = enabled;
        }

        pub fn set_auto_spin(&mut self, enabled: bool) {
            self.renderer.auto_spin = enabled;
        }

        pub fn set_reduced_motion(&mut self, enabled: bool) {
            self.renderer.reduced_motion = enabled;
        }

        pub fn set_selected_part(&mut self, part_id: Option<String>) {
            self.renderer.selected_region = match part_id.as_deref() {
                Some(id) => AnatomyRegion::from_part_id(id),
                None => AnatomyRegion::None,
            };
        }

        pub fn set_slice_plane(&mut self, axis: &str, depth_mm: f32, inverted: bool) {
            self.renderer.set_slice_plane(axis, depth_mm, inverted);
        }

        pub fn pick(&self, ndc_x: f32, ndc_y: f32) -> Option<String> {
            self.renderer
                .pick_ndc(ndc_x, ndc_y)
                .filter(|id| !id.is_empty())
                .map(|id| id.to_string())
        }

        pub fn render_frame(&mut self, dt_sec: f32) -> Result<(), JsValue> {
            self.renderer
                .render_frame(dt_sec)
                .map_err(|e| JsValue::from_str(&e))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn classifies_canonical_anatomical_regions() {
        assert_eq!(classify_point(0.0, 1.82, 0.05), AnatomyRegion::Head);
        assert_eq!(classify_point(0.0, 1.56, 0.02), AnatomyRegion::SpineCervical);
        assert_eq!(classify_point(0.05, 1.32, 0.08), AnatomyRegion::Chest);
        assert_eq!(classify_point(0.0, 1.30, -0.09), AnatomyRegion::SpineThoracic);
        assert_eq!(classify_point(0.0, 0.98, 0.08), AnatomyRegion::Abdomen);
        assert_eq!(classify_point(0.0, 0.96, -0.09), AnatomyRegion::SpineLumbar);
        assert_eq!(classify_point(0.0, 0.72, 0.05), AnatomyRegion::Pelvis);
        assert_eq!(classify_point(0.24, 1.42, 0.0), AnatomyRegion::RightShoulder);
        assert_eq!(classify_point(-0.24, 1.42, 0.0), AnatomyRegion::LeftShoulder);
        assert_eq!(classify_point(0.38, 1.12, 0.0), AnatomyRegion::RightArm);
        assert_eq!(classify_point(-0.56, 0.96, 0.0), AnatomyRegion::LeftHand);
        assert_eq!(classify_point(0.11, 0.38, 0.05), AnatomyRegion::RightThigh);
        assert_eq!(classify_point(-0.10, -0.04, 0.03), AnatomyRegion::LeftShin);
        assert_eq!(classify_point(0.10, -0.28, 0.06), AnatomyRegion::RightFoot);
    }

    #[test]
    fn parses_cc0_human_glb_and_picks_chest_and_head() {
        let glb_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../public/models/human_anatomy_cc0.glb");
        let bytes = std::fs::read(&glb_path)
            .expect("human_anatomy_cc0.glb must exist in public/models/");
        let mesh = AnatomyMesh::from_glb_bytes(&bytes).expect("GLB must parse cleanly");

        assert_eq!(mesh.vertices.len(), 13380);
        assert_eq!(mesh.indices.len() / 3, 26756);
        assert!(mesh.bounds_min.y <= -0.30 && mesh.bounds_max.y >= 1.95);

        let mut cam = OrbitCamera::default();
        cam.step(0.016, true);
        let aspect = 412.0 / 540.0;

        // Center ray aimed at thorax should intersect the chest/abdomen cleanly
        let (origin, dir) = cam.screen_to_ray(0.0, 0.25, aspect);
        let hit = pick_mesh(&mesh, origin, dir, 0.0).expect("Center thorax ray must hit mesh");
        assert!(
            hit.region == AnatomyRegion::Chest || hit.region == AnatomyRegion::Abdomen,
            "Expected Chest/Abdomen hit, got {:?}",
            hit.region
        );

        // Far corner ray should miss background cleanly
        let (bg_o, bg_d) = cam.screen_to_ray(0.95, 0.95, aspect);
        assert!(pick_mesh(&mesh, bg_o, bg_d, 0.0).is_none());
    }
}
