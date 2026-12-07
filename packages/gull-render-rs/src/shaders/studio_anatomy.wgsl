// SPDX-License-Identifier: Apache-2.0
// PocketGull Studio PBR Clay, Vesalian Ecorche & Fresnel WGSL Shader
// Compiles identically to WebGPU, WebGL2 (via wgpu/naga), Vulkan, Metal, and DX12.

struct Uniforms {
    view_proj: mat4x4<f32>,
    model: mat4x4<f32>,
    camera_pos: vec4<f32>,   // xyz = eye, w = time
    // params0: x = mode (0=surface, 1=ecorche, 2=woodcut, 3=ghost, 4=heatmap),
    //          y = selected_region_id (0=none),
    //          z = is_dark_theme (0.0 light, 1.0 dark),
    //          w = high_contrast (0.0 or 1.0)
    params0: vec4<f32>,
    // slice_plane: xyz = unit normal (0 if disabled), w = offset
    slice_plane: vec4<f32>,
    base_color: vec4<f32>,   // rgb = matte clay/alabaster tint, a = opacity
};

@group(0) @binding(0)
var<uniform> u: Uniforms;

struct VertexInput {
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) region_id: f32,
};

struct VertexOutput {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
    @location(1) world_normal: vec3<f32>,
    @location(2) uv: vec2<f32>,
    @location(3) region_id: f32,
};

@vertex
fn vs_main(in: VertexInput) -> VertexOutput {
    var out: VertexOutput;
    let world_p = u.model * vec4<f32>(in.position, 1.0);
    let world_n = normalize((u.model * vec4<f32>(in.normal, 0.0)).xyz);
    out.clip_pos = u.view_proj * world_p;
    out.world_pos = world_p.xyz;
    out.world_normal = world_n;
    out.uv = in.uv;
    out.region_id = in.region_id;
    return out;
}

fn aces_filmic(x: vec3<f32>) -> vec3<f32> {
    let a = 2.51;
    let b = 0.03;
    let c = 2.43;
    let d = 0.59;
    let e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(in: VertexOutput) -> @location(0) vec4<f32> {
    // 0. Soft Ground Pedestal Contact Shadow Disc (region_id < 0.0)
    if (in.region_id < -0.5) {
        let d = length(in.uv - vec2<f32>(0.5, 0.5)) * 2.0;
        let falloff = pow(clamp(1.0 - d, 0.0, 1.0), 2.2);
        let shadow_alpha = select(0.15, 0.28, u.params0.z > 0.5) * falloff;
        return vec4<f32>(0.04 * shadow_alpha, 0.045 * shadow_alpha, 0.05 * shadow_alpha, shadow_alpha);
    }

    // 1. Optional GPU Cross-Section Slice Plane
    let slice_n = u.slice_plane.xyz;
    let slice_active = dot(slice_n, slice_n) > 0.25;
    var slice_rim = 0.0;
    if (slice_active) {
        let signed_dist = dot(in.world_pos, slice_n) - u.slice_plane.w;
        if (signed_dist > 0.0) {
            discard;
        }
        slice_rim = smoothstep(-0.025, 0.0, signed_dist);
    }

    let N = normalize(in.world_normal);
    let V = normalize(u.camera_pos.xyz - in.world_pos);
    let NdotV = max(dot(N, V), 0.0);

    // 2. Analytical 3-Point Studio Softbox IBL + Key/Fill/Rim Lighting
    let key_dir = normalize(vec3<f32>(0.55, 0.72, 0.65));
    let fill_dir = normalize(vec3<f32>(-0.68, 0.28, 0.42));
    let rim_dir = normalize(vec3<f32>(-0.20, 0.48, -0.85));

    // Soft wrap diffuse (velvety studio clay roll-off — zero harsh plastic bands)
    let key_wrap = clamp((dot(N, key_dir) + 0.24) / 1.24, 0.0, 1.0);
    let fill_wrap = clamp((dot(N, fill_dir) + 0.35) / 1.35, 0.0, 1.0);
    let rim_term = pow(1.0 - NdotV, 3.0) * (0.45 + 0.55 * max(dot(N, rim_dir), 0.0));

    // Broad velvet specular micro-sheen (roughness ~0.80 plaster/clay)
    let H = normalize(key_dir + V);
    let spec_sheen = pow(max(dot(N, H), 0.0), 14.0) * 0.09;

    // Analytical studio hemisphere ambient + vertical cavity grounding
    let hemi = N.y * 0.5 + 0.5;
    let sky_col = select(vec3<f32>(0.94, 0.93, 0.91), vec3<f32>(0.76, 0.80, 0.86), u.params0.z > 0.5);
    let ground_col = select(vec3<f32>(0.68, 0.64, 0.60), vec3<f32>(0.26, 0.27, 0.30), u.params0.z > 0.5);
    let env_ibl = mix(ground_col, sky_col, hemi);

    // Subtle anatomical crevice AO (soft shadow under chin, axilla, pelvis)
    let ao = clamp(0.76 + 0.24 * (abs(N.z) * 0.55 + 0.45) * (0.78 + 0.22 * hemi), 0.48, 1.0);

    let key_color = vec3<f32>(1.04, 0.99, 0.93);
    let fill_color = vec3<f32>(0.84, 0.90, 0.97);
    let rim_color = select(vec3<f32>(0.98, 0.96, 0.92), vec3<f32>(0.78, 0.88, 0.95), u.params0.z > 0.5);

    var albedo = u.base_color.rgb;
    var alpha = 1.0;

    let mode = u.params0.x;
    if (mode > 0.5 && mode < 1.5) {
        // Mode 1: Smooth Vesalian Ecorche Cast (warm museum terracotta/plaster chiaroscuro)
        albedo = vec3<f32>(0.78, 0.66, 0.56);
    } else if (mode >= 1.5 && mode < 2.5) {
        // Mode 2: 1543 Vesalian Copper Woodcut Hatching
        let hatch_uv = (in.uv.x * 48.0 + in.uv.y * 36.0);
        let h1 = smoothstep(0.32, 0.58, fract(hatch_uv));
        let h2 = smoothstep(0.35, 0.62, fract(in.uv.x * 44.0 - in.uv.y * 40.0));
        var ink = 1.0;
        if (key_wrap < 0.72) { ink *= mix(0.45, 1.0, h1); }
        if (key_wrap < 0.42) { ink *= mix(0.30, 1.0, h2); }
        let paper = select(vec3<f32>(0.93, 0.90, 0.84), vec3<f32>(0.18, 0.17, 0.16), u.params0.z > 0.5);
        let stroke = select(vec3<f32>(0.16, 0.14, 0.12), vec3<f32>(0.86, 0.66, 0.34), u.params0.z > 0.5);
        albedo = mix(stroke, paper, ink);
    } else if (mode >= 3.5) {
        // Mode 4: Clinical Perfusion / Biomarker Elevation Tone
        let norm_h = clamp((in.world_pos.y + 0.33) / 2.33, 0.0, 1.0);
        albedo = mix(vec3<f32>(0.24, 0.50, 0.62), vec3<f32>(0.82, 0.42, 0.32), smoothstep(0.25, 0.80, norm_h));
    }

    // Selected anatomical region clinical highlight
    let selected_id = u.params0.y;
    let is_selected = selected_id > 0.5 && abs(in.region_id - selected_id) < 0.25;
    if (is_selected) {
        let sel_tint = vec3<f32>(0.07, 0.56, 0.52);
        albedo = mix(albedo, sel_tint, 0.58);
    }

    var lit = albedo * (env_ibl * 0.34 + key_color * key_wrap * 0.96 + fill_color * fill_wrap * 0.22) * ao;
    lit += vec3<f32>(spec_sheen) * key_color;
    lit += rim_color * rim_term * select(0.24, 0.42, u.params0.z > 0.5);

    if (is_selected) {
        lit += vec3<f32>(0.06, 0.42, 0.40) * pow(1.0 - NdotV, 1.8) * 0.55;
    }

    if (slice_rim > 0.01) {
        lit = mix(lit, vec3<f32>(0.10, 0.72, 0.66), slice_rim * 0.85);
    }

    // High-contrast low-vision mode boost
    if (u.params0.w > 0.5) {
        lit = pow(clamp(lit * 1.15, vec3<f32>(0.0), vec3<f32>(1.0)), vec3<f32>(0.92));
        lit += vec3<f32>(0.98, 0.84, 0.22) * pow(1.0 - NdotV, 2.4) * 0.45;
    }

    // Mode 3 Ghost premultiplied alpha output
    if (mode >= 2.5 && mode < 3.5) {
        let fresnel = pow(1.0 - NdotV, 2.2);
        let ghost_col = select(vec3<f32>(0.08, 0.45, 0.44), vec3<f32>(0.18, 0.78, 0.74), u.params0.z > 0.5);
        let ga = clamp(0.18 + fresnel * 0.74, 0.16, 0.92);
        return vec4<f32>(ghost_col * (0.55 + fresnel * 1.15) * ga, ga);
    }

    // ACES Filmic Tone Mapping + conditional sRGB gamma when surface format is linear (u.base_color.a > 0.5)
    var mapped = aces_filmic(lit * 1.05);
    if (u.base_color.a > 0.5) {
        mapped = pow(mapped, vec3<f32>(1.0 / 2.2));
    }
    return vec4<f32>(mapped, alpha);
}
