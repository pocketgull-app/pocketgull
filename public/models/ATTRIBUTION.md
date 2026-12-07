# 3D Anatomical Asset Attribution

## `human_anatomy_cc0.glb`
- **Source**: MakeHuman Community Base Mesh (`makehuman/data/3dobjs/base.obj`, group `body` only, excluding helper cages)
- **Upstream Repository**: `https://github.com/makehumancommunity/makehuman` (blob SHA `d26635e9326e3cca30778fd7b9c00062b03cce09`)
- **License**: **CC0 1.0 Universal (Public Domain Dedication)** per MakeHuman `LICENSE.md` Section C ("The base mesh and proxies ... have been released under CC0 1.0 Universal").
- **Processing**: Compacted to continuous anatomical `body` mesh (13,380 vertices, 26,756 triangles), normalized to PocketGull anatomical coordinates (`y: -0.33 .. 2.00`), 2 passes of volume-preserving Taubin smoothing, area-weighted smooth vertex normals, and binary glTF 2.0 packaging.
