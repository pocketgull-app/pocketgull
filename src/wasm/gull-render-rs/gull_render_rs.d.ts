/* tslint:disable */
/* eslint-disable */
export class GullWasmViewer {
  private constructor();
  free(): void;
  /**
   * Initializes a `wgpu` WebGPU/WebGL2 renderer bound directly to an HTML `<canvas>`
   * from raw `.glb` binary bytes.
   */
  static create(canvas: HTMLCanvasElement, glb_bytes: Uint8Array, is_dark_theme: boolean): Promise<GullWasmViewer>;
  backend_name(): string;
  render_frame(dt_sec: number): void;
  reset_camera(): void;
  vertex_count(): number;
  set_auto_spin(enabled: boolean): void;
  triangle_count(): number;
  set_slice_plane(axis: string, depth_mm: number, inverted: boolean): void;
  set_camera_preset(preset: string): void;
  set_high_contrast(enabled: boolean): void;
  set_selected_part(part_id?: string | null): void;
  set_reduced_motion(enabled: boolean): void;
  pick(ndc_x: number, ndc_y: number): string | undefined;
  zoom(delta: number): void;
  orbit(dx: number, dy: number): void;
  resize(width: number, height: number): void;
  set_mode(mode: string): void;
  set_theme(is_dark: boolean): void;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
  readonly memory: WebAssembly.Memory;
  readonly __wbg_gullwasmviewer_free: (a: number, b: number) => void;
  readonly gullwasmviewer_backend_name: (a: number, b: number) => void;
  readonly gullwasmviewer_create: (a: number, b: number, c: number, d: number) => number;
  readonly gullwasmviewer_orbit: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_pick: (a: number, b: number, c: number, d: number) => void;
  readonly gullwasmviewer_render_frame: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_reset_camera: (a: number) => void;
  readonly gullwasmviewer_resize: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_set_auto_spin: (a: number, b: number) => void;
  readonly gullwasmviewer_set_camera_preset: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_set_high_contrast: (a: number, b: number) => void;
  readonly gullwasmviewer_set_mode: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_set_reduced_motion: (a: number, b: number) => void;
  readonly gullwasmviewer_set_selected_part: (a: number, b: number, c: number) => void;
  readonly gullwasmviewer_set_slice_plane: (a: number, b: number, c: number, d: number, e: number) => void;
  readonly gullwasmviewer_set_theme: (a: number, b: number) => void;
  readonly gullwasmviewer_triangle_count: (a: number) => number;
  readonly gullwasmviewer_vertex_count: (a: number) => number;
  readonly gullwasmviewer_zoom: (a: number, b: number) => void;
  readonly __wbindgen_export_0: (a: number) => void;
  readonly __wbindgen_export_1: (a: number, b: number) => number;
  readonly __wbindgen_export_2: (a: number, b: number, c: number, d: number) => number;
  readonly __wbindgen_export_3: WebAssembly.Table;
  readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
  readonly __wbindgen_export_4: (a: number, b: number, c: number) => void;
  readonly __wbindgen_export_5: (a: number, b: number, c: number) => void;
  readonly __wbindgen_export_6: (a: number, b: number, c: number, d: number) => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;
/**
* Instantiates the given `module`, which can either be bytes or
* a precompiled `WebAssembly.Module`.
*
* @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
*
* @returns {InitOutput}
*/
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
* If `module_or_path` is {RequestInfo} or {URL}, makes a request and
* for everything else, calls `WebAssembly.instantiate` directly.
*
* @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
*
* @returns {Promise<InitOutput>}
*/
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
