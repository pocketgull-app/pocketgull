// SPDX-License-Identifier: Apache-2.0
//! Damped portrait-lens turntable orbit camera for clinical anatomy inspection.

use glam::{Mat4, Vec3, Vec4};

#[derive(Debug, Clone)]
pub struct OrbitCamera {
    pub yaw: f32,
    pub pitch: f32,
    pub distance: f32,
    pub target_y: f32,

    pub goal_yaw: f32,
    pub goal_pitch: f32,
    pub goal_distance: f32,
    pub goal_target_y: f32,

    pub fov_y_rad: f32,
    pub near: f32,
    pub far: f32,
}

impl Default for OrbitCamera {
    fn default() -> Self {
        Self {
            yaw: 0.0,
            pitch: 0.05,
            distance: 4.10,
            target_y: 0.78,
            goal_yaw: 0.0,
            goal_pitch: 0.05,
            goal_distance: 4.10,
            goal_target_y: 0.78,
            // 36° vertical FOV (~50mm portrait lens: zero wide-angle distortion)
            fov_y_rad: 36.0_f32.to_radians(),
            near: 0.08,
            far: 50.0,
        }
    }
}

impl OrbitCamera {
    pub fn orbit(&mut self, delta_x: f32, delta_y: f32) {
        self.goal_yaw -= delta_x * 0.0075;
        self.goal_pitch = (self.goal_pitch + delta_y * 0.0065).clamp(-1.15, 1.15);
    }

    pub fn zoom(&mut self, delta: f32) {
        self.goal_distance = (self.goal_distance * (1.0 + delta * 0.0015)).clamp(1.15, 7.5);
    }

    pub fn reset(&mut self) {
        self.goal_yaw = 0.0;
        self.goal_pitch = 0.05;
        self.goal_distance = 4.10;
        self.goal_target_y = 0.78;
    }

    pub fn set_preset(&mut self, preset: &str) {
        match preset {
            "cranial" => {
                self.goal_yaw = 0.0;
                self.goal_pitch = 0.06;
                self.goal_distance = 1.45;
                self.goal_target_y = 1.72;
            }
            "visceral" => {
                self.goal_yaw = 0.0;
                self.goal_pitch = 0.04;
                self.goal_distance = 1.85;
                self.goal_target_y = 1.16;
            }
            "spinal" | "back" => {
                self.goal_yaw = std::f32::consts::PI;
                self.goal_pitch = 0.05;
                self.goal_distance = 2.15;
                self.goal_target_y = 1.12;
            }
            "peripheral" => {
                self.goal_yaw = 0.0;
                self.goal_pitch = 0.08;
                self.goal_distance = 2.25;
                self.goal_target_y = 0.22;
            }
            "left" => {
                self.goal_yaw = -std::f32::consts::FRAC_PI_2;
                self.goal_pitch = 0.05;
                self.goal_distance = 3.95;
                self.goal_target_y = 0.84;
            }
            "right" => {
                self.goal_yaw = std::f32::consts::FRAC_PI_2;
                self.goal_pitch = 0.05;
                self.goal_distance = 3.95;
                self.goal_target_y = 0.84;
            }
            _ => self.reset(),
        }
    }

    pub fn step(&mut self, dt_sec: f32, reduced_motion: bool) {
        if reduced_motion {
            self.yaw = self.goal_yaw;
            self.pitch = self.goal_pitch;
            self.distance = self.goal_distance;
            self.target_y = self.goal_target_y;
            return;
        }
        let alpha = 1.0 - (-10.0 * dt_sec.clamp(0.0, 0.1)).exp();
        self.yaw += (self.goal_yaw - self.yaw) * alpha;
        self.pitch += (self.goal_pitch - self.pitch) * alpha;
        self.distance += (self.goal_distance - self.distance) * alpha;
        self.target_y += (self.goal_target_y - self.target_y) * alpha;
    }

    pub fn eye_position(&self) -> Vec3 {
        let cos_p = self.pitch.cos();
        let x = self.distance * cos_p * self.yaw.sin();
        let y = self.target_y + self.distance * self.pitch.sin();
        let z = self.distance * cos_p * self.yaw.cos();
        Vec3::new(x, y, z)
    }

    pub fn target(&self) -> Vec3 {
        Vec3::new(0.0, self.target_y, 0.0)
    }

    pub fn view_matrix(&self) -> Mat4 {
        Mat4::look_at_rh(self.eye_position(), self.target(), Vec3::Y)
    }

    pub fn proj_matrix(&self, aspect: f32) -> Mat4 {
        // wgpu clip space Z is [0, 1] -> perspective_rh matches natively
        Mat4::perspective_rh(self.fov_y_rad, aspect.max(0.1), self.near, self.far)
    }

    pub fn view_proj(&self, aspect: f32) -> Mat4 {
        self.proj_matrix(aspect) * self.view_matrix()
    }

    /// Generates a normalized world-space ray `(origin, direction)` from NDC coordinates `[-1, 1]`.
    pub fn screen_to_ray(&self, ndc_x: f32, ndc_y: f32, aspect: f32) -> (Vec3, Vec3) {
        let inv_vp = self.view_proj(aspect).inverse();
        let near_clip = inv_vp * Vec4::new(ndc_x, ndc_y, 0.0, 1.0);
        let far_clip = inv_vp * Vec4::new(ndc_x, ndc_y, 1.0, 1.0);
        let near_world = near_clip.truncate() / near_clip.w;
        let far_world = far_clip.truncate() / far_clip.w;
        let dir = (far_world - near_world).normalize_or_zero();
        (near_world, dir)
    }
}
