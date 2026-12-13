// SPDX-License-Identifier: Apache-2.0
//! Zero-JS binary glTF 2.0 (.glb) anatomical mesh parser with smooth normal
//! guarantee and per-vertex clinical region tagging.

use bytemuck::{Pod, Zeroable};
use glam::{Vec2, Vec3};

use crate::anatomy::classify_point;

#[repr(C)]
#[derive(Copy, Clone, Debug, Pod, Zeroable)]
pub struct Vertex {
    pub position: [f32; 3],
    pub normal: [f32; 3],
    pub uv: [f32; 2],
    pub region_id: f32,
}

impl Vertex {
    pub const ATTRIBS: [wgpu::VertexAttribute; 4] = wgpu::vertex_attr_array![
        0 => Float32x3,
        1 => Float32x3,
        2 => Float32x2,
        3 => Float32
    ];

    pub fn desc() -> wgpu::VertexBufferLayout<'static> {
        wgpu::VertexBufferLayout {
            array_stride: std::mem::size_of::<Vertex>() as wgpu::BufferAddress,
            step_mode: wgpu::VertexStepMode::Vertex,
            attributes: &Self::ATTRIBS,
        }
    }
}

#[derive(Debug, Clone)]
pub struct AnatomyMesh {
    pub vertices: Vec<Vertex>,
    pub indices: Vec<u32>,
    pub bounds_min: Vec3,
    pub bounds_max: Vec3,
}

impl AnatomyMesh {
    /// Parses a binary `.glb` slice into an indexed, smooth-normal, region-tagged `AnatomyMesh`.
    pub fn from_glb_bytes(bytes: &[u8]) -> Result<Self, String> {
        let gltf = gltf::Gltf::from_slice(bytes)
            .map_err(|e| format!("Failed to parse GLB header/JSON: {e}"))?;
        let blob = gltf
            .blob
            .as_deref()
            .ok_or_else(|| "GLB is missing binary BIN chunk".to_string())?;

        let mut positions: Vec<[f32; 3]> = Vec::new();
        let mut normals: Vec<[f32; 3]> = Vec::new();
        let mut uvs: Vec<[f32; 2]> = Vec::new();
        let mut indices: Vec<u32> = Vec::new();

        for mesh in gltf.meshes() {
            for primitive in mesh.primitives() {
                let reader = primitive.reader(|buffer| match buffer.source() {
                    gltf::buffer::Source::Bin => Some(blob),
                    gltf::buffer::Source::Uri(_) => None,
                });

                let base_vertex = positions.len() as u32;
                let prim_positions: Vec<[f32; 3]> = reader
                    .read_positions()
                    .ok_or_else(|| "GLB primitive missing POSITION attribute".to_string())?
                    .collect();
                let count = prim_positions.len();
                positions.extend_from_slice(&prim_positions);

                if let Some(iter) = reader.read_normals() {
                    normals.extend(iter);
                } else {
                    normals.extend(std::iter::repeat([0.0, 1.0, 0.0]).take(count));
                }

                if let Some(iter) = reader.read_tex_coords(0) {
                    uvs.extend(iter.into_f32());
                } else {
                    uvs.extend(std::iter::repeat([0.0, 0.0]).take(count));
                }

                if let Some(idx_reader) = reader.read_indices() {
                    indices.extend(idx_reader.into_u32().map(|i| i + base_vertex));
                } else {
                    indices.extend((0..count as u32).map(|i| i + base_vertex));
                }
            }
        }

        if positions.is_empty() || indices.len() < 3 {
            return Err("GLB contained no renderable triangles".to_string());
        }

        // Compute bounds and normalize to PocketGull frame if outside expected anatomical span
        let mut min_v = Vec3::splat(f32::INFINITY);
        let mut max_v = Vec3::splat(f32::NEG_INFINITY);
        for p in &positions {
            let v = Vec3::from_array(*p);
            min_v = min_v.min(v);
            max_v = max_v.max(v);
        }

        let height = (max_v.y - min_v.y).max(0.001);
        let needs_normalize = (height - 2.33).abs() > 0.25 || (min_v.y + 0.33).abs() > 0.25;
        if needs_normalize {
            let scale = 2.33 / height;
            let cx = (min_v.x + max_v.x) * 0.5;
            let cz = (min_v.z + max_v.z) * 0.5;
            for p in &mut positions {
                p[0] = (p[0] - cx) * scale;
                p[1] = (p[1] - min_v.y) * scale - 0.33;
                p[2] = (p[2] - cz) * scale;
            }
            min_v = Vec3::splat(f32::INFINITY);
            max_v = Vec3::splat(f32::NEG_INFINITY);
            for p in &positions {
                let v = Vec3::from_array(*p);
                min_v = min_v.min(v);
                max_v = max_v.max(v);
            }
        }

        // Ensure smooth unit-length normals
        let mut has_zero_normals = false;
        for n in &normals {
            if Vec3::from_array(*n).length_squared() < 0.01 {
                has_zero_normals = true;
                break;
            }
        }
        if has_zero_normals || normals.len() != positions.len() {
            normals = compute_smooth_normals(&positions, &indices);
        }

        let mut vertices = Vec::with_capacity(positions.len());
        for i in 0..positions.len() {
            let p = positions[i];
            let n = Vec3::from_array(normals[i]).normalize_or_zero();
            let uv = if i < uvs.len() {
                uvs[i]
            } else {
                let u = p[0].atan2(p[2]) / std::f32::consts::TAU + 0.5;
                let v = (p[1] - min_v.y) / (max_v.y - min_v.y).max(0.001);
                Vec2::new(u, v).to_array()
            };
            let region = classify_point(p[0], p[1], p[2]);
            vertices.push(Vertex {
                position: p,
                normal: n.to_array(),
                uv,
                region_id: region.as_u32() as f32,
            });
        }

        Ok(Self {
            vertices,
            indices,
            bounds_min: min_v,
            bounds_max: max_v,
        })
    }
}

fn compute_smooth_normals(positions: &[[f32; 3]], indices: &[u32]) -> Vec<[f32; 3]> {
    let mut accum = vec![Vec3::ZERO; positions.len()];
    for tri in indices.chunks_exact(3) {
        let (ia, ib, ic) = (tri[0] as usize, tri[1] as usize, tri[2] as usize);
        if ia >= positions.len() || ib >= positions.len() || ic >= positions.len() {
            continue;
        }
        let a = Vec3::from_array(positions[ia]);
        let b = Vec3::from_array(positions[ib]);
        let c = Vec3::from_array(positions[ic]);
        let face_n = (b - a).cross(c - a);
        accum[ia] += face_n;
        accum[ib] += face_n;
        accum[ic] += face_n;
    }
    accum
        .into_iter()
        .map(|n| n.normalize_or_zero().to_array())
        .collect()
}

/// Builds a subtle studio pedestal shadow disc underneath the feet (y = -0.335).
pub fn build_ground_disc(radius: f32, y: f32, segments: u32) -> (Vec<Vertex>, Vec<u32>) {
    let mut verts = Vec::with_capacity((segments + 2) as usize);
    let mut idxs = Vec::with_capacity((segments * 3) as usize);

    verts.push(Vertex {
        position: [0.0, y, 0.0],
        normal: [0.0, 1.0, 0.0],
        uv: [0.5, 0.5],
        region_id: -1.0, // Sentinel: studio floor shadow disc
    });

    for s in 0..=segments {
        let theta = (s as f32 / segments as f32) * std::f32::consts::TAU;
        let x = theta.cos() * radius;
        let z = theta.sin() * radius;
        verts.push(Vertex {
            position: [x, y, z],
            normal: [0.0, 1.0, 0.0],
            uv: [0.5 + 0.5 * theta.cos(), 0.5 + 0.5 * theta.sin()],
            region_id: -1.0,
        });
    }

    for s in 0..segments {
        idxs.push(0);
        idxs.push(s + 2);
        idxs.push(s + 1);
    }

    (verts, idxs)
}
