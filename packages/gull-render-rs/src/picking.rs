// SPDX-License-Identifier: Apache-2.0
//! Synchronous sub-millisecond Möller–Trumbore ray-triangle picking in pure Rust.
//! Avoids GPU readback stalls on mobile WebGL2/WebGPU while returning exact 3D hit points.

use glam::Vec3;

use crate::anatomy::{classify_point, AnatomyRegion};
use crate::glb::AnatomyMesh;

#[derive(Debug, Clone, Copy)]
pub struct PickHit {
    pub distance: f32,
    pub point: Vec3,
    pub region: AnatomyRegion,
}

/// Fast slab AABB intersection check to skip ray-triangle work when tapping background space.
fn ray_intersects_aabb(origin: Vec3, dir: Vec3, bmin: Vec3, bmax: Vec3) -> bool {
    let mut tmin = 0.0_f32;
    let mut tmax = f32::INFINITY;

    for axis in 0..3 {
        let o = origin[axis];
        let d = dir[axis];
        let min_b = bmin[axis];
        let max_b = bmax[axis];
        if d.abs() < 1e-7 {
            if o < min_b || o > max_b {
                return false;
            }
        } else {
            let inv_d = 1.0 / d;
            let mut t1 = (min_b - o) * inv_d;
            let mut t2 = (max_b - o) * inv_d;
            if t1 > t2 {
                std::mem::swap(&mut t1, &mut t2);
            }
            tmin = tmin.max(t1);
            tmax = tmax.min(t2);
            if tmin > tmax {
                return false;
            }
        }
    }
    true
}

/// Intersects a world-space ray against the sculpted `AnatomyMesh` and returns the closest hit.
pub fn pick_mesh(mesh: &AnatomyMesh, origin: Vec3, dir: Vec3, model_yaw: f32) -> Option<PickHit> {
    // Transform ray into mesh local space if the model is rotated by auto-spin
    let (local_origin, local_dir) = if model_yaw.abs() > 1e-5 {
        let rot = glam::Mat3::from_rotation_y(-model_yaw);
        (rot * origin, (rot * dir).normalize_or_zero())
    } else {
        (origin, dir)
    };

    if !ray_intersects_aabb(local_origin, local_dir, mesh.bounds_min, mesh.bounds_max) {
        return None;
    }

    let mut closest_t = f32::INFINITY;
    let eps = 1e-6_f32;

    for tri in mesh.indices.chunks_exact(3) {
        let v0 = Vec3::from_array(mesh.vertices[tri[0] as usize].position);
        let v1 = Vec3::from_array(mesh.vertices[tri[1] as usize].position);
        let v2 = Vec3::from_array(mesh.vertices[tri[2] as usize].position);

        let e1 = v1 - v0;
        let e2 = v2 - v0;
        let pvec = local_dir.cross(e2);
        let det = e1.dot(pvec);
        if det.abs() < eps {
            continue;
        }
        let inv_det = 1.0 / det;
        let tvec = local_origin - v0;
        let u = tvec.dot(pvec) * inv_det;
        if !(0.0..=1.0).contains(&u) {
            continue;
        }
        let qvec = tvec.cross(e1);
        let v = local_dir.dot(qvec) * inv_det;
        if v < 0.0 || u + v > 1.0 {
            continue;
        }
        let t = e2.dot(qvec) * inv_det;
        if t > eps && t < closest_t {
            closest_t = t;
        }
    }

    if !closest_t.is_finite() {
        return None;
    }

    let hit_local = local_origin + local_dir * closest_t;
    let region = classify_point(hit_local.x, hit_local.y, hit_local.z);
    Some(PickHit {
        distance: closest_t,
        point: hit_local,
        region,
    })
}
