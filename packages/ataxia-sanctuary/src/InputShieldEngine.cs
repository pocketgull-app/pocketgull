// SPDX-License-Identifier: Apache-2.0
using System;
using System.Runtime.InteropServices;
using System.Threading;

namespace PocketGull.Sanctuary {
    public enum VialAction {
        ToggleDeck,
        SceneNext,
        ScenePrev,
        MotorNext,
        ToggleBreathPacer,
        SolarScene,
        SafetyRestore
    }

    public sealed class InputShieldEngine : IDisposable {
        private const int WH_KEYBOARD_LL = 13;
        private const int WH_MOUSE_LL    = 14;

        private const int WM_KEYDOWN     = 0x0100;
        private const int WM_KEYUP       = 0x0101;
        private const int WM_SYSKEYDOWN  = 0x0104;
        private const int WM_SYSKEYUP    = 0x0105;
        private const int WM_LBUTTONDOWN = 0x0201;
        private const int WM_LBUTTONUP   = 0x0202;
        private const int WM_RBUTTONDOWN = 0x0204;
        private const int WM_RBUTTONUP   = 0x0205;
        private const int WM_XBUTTONDOWN = 0x020B;
        private const int WM_XBUTTONUP   = 0x020C;

        private const int XBUTTON1 = 0x0001;
        private const int XBUTTON2 = 0x0002;

        private const uint LLMHF_INJECTED = 0x00000001;
        private const uint LLKHF_INJECTED = 0x00000010;

        private const uint INPUT_KEYBOARD  = 1;
        private const uint KEYEVENTF_KEYUP = 0x0002;

        private const ushort VK_ESCAPE           = 0x1B;
        private const ushort VK_H                = 0x48;
        private const ushort VK_S                = 0x53;
        private const ushort VK_LWIN             = 0x5B;
        private const ushort VK_F13              = 0x7C;
        private const ushort VK_F14              = 0x7D;
        private const ushort VK_F15              = 0x7E;
        private const ushort VK_F16              = 0x7F;
        private const ushort VK_F17              = 0x80;
        private const ushort VK_F18              = 0x81;
        private const ushort VK_F19              = 0x82;
        private const ushort VK_F20              = 0x83;
        private const ushort VK_F24              = 0x87;
        private const ushort VK_LCONTROL         = 0xA2;
        private const ushort VK_VOLUME_MUTE      = 0xAD;
        private const ushort VK_MEDIA_PLAY_PAUSE = 0xB3;

        private const ulong PANIC_ESC_WINDOW_MS  = 1200UL;
        private const ulong VIAL_DETENT_GUARD_MS = 150UL;

        private delegate IntPtr LowLevelHookProc(int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr SetWindowsHookEx(int idHook, LowLevelHookProc lpfn, IntPtr hMod, uint dwThreadId);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool UnhookWindowsHookEx(IntPtr hhk);

        [DllImport("user32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);

        [DllImport("kernel32.dll", CharSet = CharSet.Auto, SetLastError = true)]
        private static extern IntPtr GetModuleHandle(string lpModuleName);

        [DllImport("kernel32.dll")]
        private static extern ulong GetTickCount64();

        [DllImport("user32.dll", SetLastError = true)]
        private static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

        private readonly LowLevelHookProc _mouseDelegate;
        private readonly LowLevelHookProc _keyDelegate;
        private readonly SynchronizationContext _uiContext;

        private IntPtr _mouseHook = IntPtr.Zero;
        private IntPtr _keyHook   = IntPtr.Zero;

        private volatile int _bounceThresholdMs = 65;
        private volatile int _keyBounceThresholdMs = 0;
        private volatile bool _sideChordsEnabled = true;
        private volatile bool _useVoiceAccessChord = true;
        private volatile bool _vialDialEnabled = true;

        private ulong _lastLeftUpTick  = 0;
        private ulong _lastRightUpTick = 0;
        private bool _suppressNextLeftUp  = false;
        private bool _suppressNextRightUp = false;

        private readonly ulong[] _lastKeyUpTicks = new ulong[256];
        private readonly bool[] _suppressNextKeyUp = new bool[256];

        private ulong _escTick1 = 0;
        private ulong _escTick2 = 0;
        private ulong _lastDialStepTick = 0;

        public event EventHandler PanicRevertRequested;
        public event Action<VialAction> VialActionRequested;

        public InputShieldEngine() {
            _mouseDelegate = MouseHookCallback;
            _keyDelegate   = KeyboardHookCallback;
            _uiContext     = SynchronizationContext.Current;
        }

        public int BounceThresholdMs {
            get { return _bounceThresholdMs; }
            set { _bounceThresholdMs = value >= 0 ? value : 0; }
        }

        public int KeyBounceThresholdMs {
            get { return _keyBounceThresholdMs; }
            set { _keyBounceThresholdMs = value >= 0 ? value : 0; }
        }

        public bool SideChordsEnabled {
            get { return _sideChordsEnabled; }
            set { _sideChordsEnabled = value; }
        }

        public bool UseVoiceAccessChord {
            get { return _useVoiceAccessChord; }
            set { _useVoiceAccessChord = value; }
        }

        public bool VialDialEnabled {
            get { return _vialDialEnabled; }
            set { _vialDialEnabled = value; }
        }

        public static bool SelfTest() {
            int inputSize = Marshal.SizeOf(typeof(INPUT));
            bool structValid = (IntPtr.Size == 8 ? inputSize == 40 : inputSize == 28);
            return structValid && GetTickCount64() > 0;
        }

        public void StartHooks() {
            IntPtr hMod = GetModuleHandle(null);
            if (_mouseHook == IntPtr.Zero) {
                _mouseHook = SetWindowsHookEx(WH_MOUSE_LL, _mouseDelegate, hMod, 0);
            }
            if (_keyHook == IntPtr.Zero) {
                _keyHook = SetWindowsHookEx(WH_KEYBOARD_LL, _keyDelegate, hMod, 0);
            }
        }

        public void StopHooks() {
            if (_mouseHook != IntPtr.Zero) {
                UnhookWindowsHookEx(_mouseHook);
                _mouseHook = IntPtr.Zero;
            }
            if (_keyHook != IntPtr.Zero) {
                UnhookWindowsHookEx(_keyHook);
                _keyHook = IntPtr.Zero;
            }
        }

        public void RearmHooks() {
            StopHooks();
            Array.Clear(_lastKeyUpTicks, 0, _lastKeyUpTicks.Length);
            Array.Clear(_suppressNextKeyUp, 0, _suppressNextKeyUp.Length);
            _lastLeftUpTick = 0;
            _lastRightUpTick = 0;
            _suppressNextLeftUp = false;
            _suppressNextRightUp = false;
            _lastDialStepTick = 0;
            StartHooks();
        }

        public void Dispose() {
            StopHooks();
        }

        private IntPtr MouseHookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
            if (nCode >= 0) {
                MSLLHOOKSTRUCT hs = (MSLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(MSLLHOOKSTRUCT));
                bool injected = (hs.flags & LLMHF_INJECTED) != 0;

                if (!injected) {
                    int msg = wParam.ToInt32();
                    int bounceLimit = _bounceThresholdMs;

                    // 1. Contact Switch Bounce Guard
                    if (bounceLimit > 0) {
                        ulong now = GetTickCount64();
                        ulong threshold = (ulong)bounceLimit;

                        if (msg == WM_LBUTTONDOWN) {
                            if (_lastLeftUpTick > 0 && (now - _lastLeftUpTick) < threshold) {
                                _suppressNextLeftUp = true;
                                return (IntPtr)1;
                            }
                        } else if (msg == WM_LBUTTONUP) {
                            _lastLeftUpTick = now;
                            if (_suppressNextLeftUp) {
                                _suppressNextLeftUp = false;
                                return (IntPtr)1;
                            }
                        } else if (msg == WM_RBUTTONDOWN) {
                            if (_lastRightUpTick > 0 && (now - _lastRightUpTick) < threshold) {
                                _suppressNextRightUp = true;
                                return (IntPtr)1;
                            }
                        } else if (msg == WM_RBUTTONUP) {
                            _lastRightUpTick = now;
                            if (_suppressNextRightUp) {
                                _suppressNextRightUp = false;
                                return (IntPtr)1;
                            }
                        }
                    }

                    // 2. Optional Side-Button Assistive Chords (Win+H Voice Typing & Double-Ctrl Mouse Sonar)
                    if (_sideChordsEnabled && (msg == WM_XBUTTONDOWN || msg == WM_XBUTTONUP)) {
                        int button = (int)(hs.mouseData >> 16);
                        if (button == XBUTTON1 || button == XBUTTON2) {
                            if (msg == WM_XBUTTONDOWN) {
                                if (button == XBUTTON1) {
                                    bool voiceAccess = _useVoiceAccessChord;
                                    ThreadPool.QueueUserWorkItem(delegate {
                                        if (voiceAccess) {
                                            SendWinVoiceAccess();
                                        } else {
                                            SendWinVoiceTyping();
                                        }
                                    });
                                } else {
                                    ThreadPool.QueueUserWorkItem(delegate { SendDoubleCtrlSonar(); });
                                }
                            }
                            return (IntPtr)1;
                        }
                    }
                }
            }
            return CallNextHookEx(_mouseHook, nCode, wParam, lParam);
        }

        private static bool IsBounceExemptKey(uint vk) {
            if (vk == VK_ESCAPE) return true;
            if (vk >= 0x10 && vk <= 0x12) return true;
            if (vk >= 0xA0 && vk <= 0xA5) return true;
            if (vk == 0x5B || vk == 0x5C) return true;
            if (vk >= VK_F13 && vk <= VK_F24) return true;
            if (vk >= VK_VOLUME_MUTE && vk <= VK_MEDIA_PLAY_PAUSE) return true;
            return false;
        }

        private IntPtr KeyboardHookCallback(int nCode, IntPtr wParam, IntPtr lParam) {
            if (nCode >= 0) {
                int msg = wParam.ToInt32();
                bool isDown = (msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN);
                bool isUp   = (msg == WM_KEYUP || msg == WM_SYSKEYUP);
                if (isDown || isUp) {
                    KBDLLHOOKSTRUCT ks = (KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(KBDLLHOOKSTRUCT));
                    bool injected = (ks.flags & LLKHF_INJECTED) != 0;
                    if (!injected) {
                        uint vk = ks.vkCode;
                        if (isDown && vk == VK_ESCAPE) {
                            ulong now = GetTickCount64();
                            if (_escTick1 > 0 && _escTick2 > 0 && (now - _escTick1) <= PANIC_ESC_WINDOW_MS) {
                                _escTick1 = 0;
                                _escTick2 = 0;
                                RaisePanicRevert();
                            } else {
                                _escTick1 = _escTick2;
                                _escTick2 = now;
                            }
                        } else if (_vialDialEnabled && vk >= VK_F13 && vk <= VK_F20) {
                            if (isDown) {
                                ulong now = GetTickCount64();
                                if (vk == VK_F13) {
                                    RaiseVialAction(VialAction.ToggleDeck);
                                } else if (vk == VK_F14) {
                                    if (_lastDialStepTick == 0 || (now - _lastDialStepTick) >= VIAL_DETENT_GUARD_MS) {
                                        _lastDialStepTick = now;
                                        RaiseVialAction(VialAction.SceneNext);
                                    }
                                } else if (vk == VK_F15) {
                                    if (_lastDialStepTick == 0 || (now - _lastDialStepTick) >= VIAL_DETENT_GUARD_MS) {
                                        _lastDialStepTick = now;
                                        RaiseVialAction(VialAction.ScenePrev);
                                    }
                                } else if (vk == VK_F16) {
                                    bool voiceAccess = _useVoiceAccessChord;
                                    ThreadPool.QueueUserWorkItem(delegate {
                                        if (voiceAccess) {
                                            SendWinVoiceAccess();
                                        } else {
                                            SendWinVoiceTyping();
                                        }
                                    });
                                } else if (vk == VK_F17) {
                                    RaiseVialAction(VialAction.MotorNext);
                                } else if (vk == VK_F18) {
                                    RaiseVialAction(VialAction.ToggleBreathPacer);
                                } else if (vk == VK_F19) {
                                    RaiseVialAction(VialAction.SolarScene);
                                } else if (vk == VK_F20) {
                                    RaiseVialAction(VialAction.SafetyRestore);
                                }
                            }
                            return (IntPtr)1;
                        } else if (_keyBounceThresholdMs > 0 && vk < 256 && !IsBounceExemptKey(vk)) {
                            ulong now = GetTickCount64();
                            ulong threshold = (ulong)_keyBounceThresholdMs;
                            if (isUp) {
                                _lastKeyUpTicks[vk] = now;
                                if (_suppressNextKeyUp[vk]) {
                                    _suppressNextKeyUp[vk] = false;
                                    return (IntPtr)1;
                                }
                            } else if (isDown) {
                                if (_lastKeyUpTicks[vk] > 0 && (now - _lastKeyUpTicks[vk]) < threshold) {
                                    _suppressNextKeyUp[vk] = true;
                                    return (IntPtr)1;
                                }
                                _lastKeyUpTicks[vk] = 0;
                            }
                        }
                    }
                }
            }
            // Never swallow Esc so normal application behavior is 100% preserved
            return CallNextHookEx(_keyHook, nCode, wParam, lParam);
        }

        private void RaiseVialAction(VialAction action) {
            Action<VialAction> handler = VialActionRequested;
            if (handler == null) return;
            if (_uiContext != null) {
                _uiContext.Post(delegate { handler(action); }, null);
            } else {
                ThreadPool.QueueUserWorkItem(delegate { handler(action); });
            }
        }

        private void RaisePanicRevert() {
            EventHandler handler = PanicRevertRequested;
            if (handler == null) return;
            if (_uiContext != null) {
                _uiContext.Post(delegate { handler(this, EventArgs.Empty); }, null);
            } else {
                ThreadPool.QueueUserWorkItem(delegate { handler(this, EventArgs.Empty); });
            }
        }

        private static INPUT MakeKey(ushort vk, bool keyUp) {
            INPUT inp = new INPUT();
            inp.type = INPUT_KEYBOARD;
            inp.u.ki.wVk = vk;
            inp.u.ki.dwFlags = keyUp ? KEYEVENTF_KEYUP : 0;
            return inp;
        }

        private static void SendWinVoiceAccess() {
            INPUT[] chord = new INPUT[] {
                MakeKey(VK_LWIN, false),
                MakeKey(VK_LCONTROL, false),
                MakeKey(VK_S, false),
                MakeKey(VK_S, true),
                MakeKey(VK_LCONTROL, true),
                MakeKey(VK_LWIN, true)
            };
            SendInput((uint)chord.Length, chord, Marshal.SizeOf(typeof(INPUT)));
        }

        private static void SendWinVoiceTyping() {
            INPUT[] chord = new INPUT[] {
                MakeKey(VK_LWIN, false),
                MakeKey(VK_H, false),
                MakeKey(VK_H, true),
                MakeKey(VK_LWIN, true)
            };
            SendInput((uint)chord.Length, chord, Marshal.SizeOf(typeof(INPUT)));
        }

        private static void SendDoubleCtrlSonar() {
            int cb = Marshal.SizeOf(typeof(INPUT));
            INPUT[] tap = new INPUT[] {
                MakeKey(VK_LCONTROL, false),
                MakeKey(VK_LCONTROL, true)
            };
            SendInput((uint)tap.Length, tap, cb);
            Thread.Sleep(45);
            SendInput((uint)tap.Length, tap, cb);
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct POINT {
            public int x;
            public int y;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MSLLHOOKSTRUCT {
            public POINT pt;
            public uint mouseData;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KBDLLHOOKSTRUCT {
            public uint vkCode;
            public uint scanCode;
            public uint flags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct INPUT {
            public uint type;
            public InputUnion u;
        }

        [StructLayout(LayoutKind.Explicit)]
        private struct InputUnion {
            [FieldOffset(0)] public MOUSEINPUT mi;
            [FieldOffset(0)] public KEYBDINPUT ki;
            [FieldOffset(0)] public HARDWAREINPUT hi;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct MOUSEINPUT {
            public int dx;
            public int dy;
            public uint mouseData;
            public uint dwFlags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct KEYBDINPUT {
            public ushort wVk;
            public ushort wScan;
            public uint dwFlags;
            public uint time;
            public IntPtr dwExtraInfo;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct HARDWAREINPUT {
            public uint uMsg;
            public ushort wParamL;
            public ushort wParamH;
        }
    }
}
