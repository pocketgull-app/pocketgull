// SPDX-License-Identifier: Apache-2.0
//! Anatomical region taxonomy and 3D coordinate classifier aligned to PocketGull's
//! normalized mannequin space (feet at y = -0.33, crown at y = 2.00, facing +Z).

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
#[repr(u32)]
pub enum AnatomyRegion {
    None = 0,
    Head = 1,
    SpineCervical = 2,
    Chest = 3,
    Abdomen = 4,
    Pelvis = 5,
    RightShoulder = 6,
    LeftShoulder = 7,
    RightArm = 8,
    LeftArm = 9,
    RightHand = 10,
    LeftHand = 11,
    RightThigh = 12,
    LeftThigh = 13,
    RightShin = 14,
    LeftShin = 15,
    RightFoot = 16,
    LeftFoot = 17,
    SpineThoracic = 18,
    SpineLumbar = 19,
}

impl AnatomyRegion {
    pub fn as_part_id(self) -> &'static str {
        match self {
            Self::None => "",
            Self::Head => "head",
            Self::SpineCervical => "spine_cervical",
            Self::Chest => "chest",
            Self::Abdomen => "abdomen",
            Self::Pelvis => "pelvis",
            Self::RightShoulder => "r_shoulder",
            Self::LeftShoulder => "l_shoulder",
            Self::RightArm => "r_arm",
            Self::LeftArm => "l_arm",
            Self::RightHand => "r_hand",
            Self::LeftHand => "l_hand",
            Self::RightThigh => "r_thigh",
            Self::LeftThigh => "l_thigh",
            Self::RightShin => "r_shin",
            Self::LeftShin => "l_shin",
            Self::RightFoot => "r_foot",
            Self::LeftFoot => "l_foot",
            Self::SpineThoracic => "spine_thoracic",
            Self::SpineLumbar => "spine_lumbar",
        }
    }

    pub fn from_part_id(id: &str) -> Self {
        match id {
            "head" | "brain" | "oral_fdi_teeth" => Self::Head,
            "spine_cervical" | "thyroid" => Self::SpineCervical,
            "chest" | "heart" | "lungs" => Self::Chest,
            "abdomen" | "liver" | "stomach" | "kidneys" => Self::Abdomen,
            "pelvis" | "spine_sacral" => Self::Pelvis,
            "r_shoulder" => Self::RightShoulder,
            "l_shoulder" => Self::LeftShoulder,
            "r_arm" | "dermatome_c6_c8" => Self::RightArm,
            "l_arm" => Self::LeftArm,
            "r_hand" => Self::RightHand,
            "l_hand" => Self::LeftHand,
            "r_thigh" | "orthopedic_femur_fixation" => Self::RightThigh,
            "l_thigh" => Self::LeftThigh,
            "r_shin" | "dermatome_l4_l5" | "silica_bone_scaffold" => Self::RightShin,
            "l_shin" => Self::LeftShin,
            "r_foot" => Self::RightFoot,
            "l_foot" => Self::LeftFoot,
            "spine_thoracic" => Self::SpineThoracic,
            "spine_lumbar" | "orthopedic_lumbar_hardware" => Self::SpineLumbar,
            _ => Self::None,
        }
    }

    pub fn as_u32(self) -> u32 {
        self as u32
    }
}

/// Classifies a 3D point on the normalized human body surface (`y: -0.33..2.00`)
/// into its canonical PocketGull anatomical region.
pub fn classify_point(x: f32, y: f32, z: f32) -> AnatomyRegion {
    let abs_x = x.abs();

    // 1. Head & Cranium
    if y >= 1.63 {
        return AnatomyRegion::Head;
    }

    // 2. Neck / Cervical Spine
    if y >= 1.49 && abs_x < 0.13 {
        return AnatomyRegion::SpineCervical;
    }

    // 3. Upper Extremities (A-pose arms extend laterally from |x| > 0.21)
    if y >= 0.72 && y <= 1.56 {
        // Hands (distal A-pose sweep)
        if abs_x >= 0.49 && y < 1.15 {
            return if x >= 0.0 {
                AnatomyRegion::RightHand
            } else {
                AnatomyRegion::LeftHand
            };
        }
        // Shoulders / Deltoids
        if y >= 1.33 && abs_x >= 0.18 && abs_x < 0.31 {
            return if x >= 0.0 {
                AnatomyRegion::RightShoulder
            } else {
                AnatomyRegion::LeftShoulder
            };
        }
        // Upper arms & forearms
        if abs_x >= 0.24 {
            return if x >= 0.0 {
                AnatomyRegion::RightArm
            } else {
                AnatomyRegion::LeftArm
            };
        }
    }

    // 4. Thorax / Chest / Thoracic Spine
    if y >= 1.14 {
        if z < -0.05 && abs_x < 0.085 {
            return AnatomyRegion::SpineThoracic;
        }
        return AnatomyRegion::Chest;
    }

    // 5. Abdomen / Lumbar Spine
    if y >= 0.86 {
        if z < -0.05 && abs_x < 0.085 {
            return AnatomyRegion::SpineLumbar;
        }
        return AnatomyRegion::Abdomen;
    }

    // 6. Pelvis & Hips
    if y >= 0.58 {
        return AnatomyRegion::Pelvis;
    }

    // 7. Lower Extremities: Thighs, Shins/Calves, Feet
    if y >= 0.17 {
        return if x >= 0.0 {
            AnatomyRegion::RightThigh
        } else {
            AnatomyRegion::LeftThigh
        };
    }

    if y >= -0.22 {
        return if x >= 0.0 {
            AnatomyRegion::RightShin
        } else {
            AnatomyRegion::LeftShin
        };
    }

    if x >= 0.0 {
        AnatomyRegion::RightFoot
    } else {
        AnatomyRegion::LeftFoot
    }
}
