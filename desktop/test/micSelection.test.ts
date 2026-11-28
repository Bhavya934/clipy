import { describe, expect, it } from "vitest";
import type { AudioDeviceDto, AudioOptionsDto } from "../src/lib/bridge";
import {
  defaultAudioDeviceId,
  disconnectedMicDeviceId,
  micDeviceConnected,
  micDeviceIdForCheck,
  resolveAudioOptions,
} from "../src/lib/micSelection";

const builtIn: AudioDeviceDto = { id: "builtin", name: "MacBook Microphone", is_default: true };
const usb: AudioDeviceDto = { id: "usb-1", name: "USB Mic", is_default: false };
const headset: AudioDeviceDto = { id: "headset", name: "Headset", is_default: false };

function options(overrides: Partial<AudioOptionsDto> = {}): AudioOptionsDto {
  return { includeSystemAudio: true, includeMic: true, micDeviceId: "usb-1", reduceNoise: true, ...overrides };
}

describe("defaultAudioDeviceId", () => {
  it("picks the device the system marks as default", () => {
    expect(defaultAudioDeviceId([usb, builtIn])).toBe("builtin");
  });

  it("falls back to the first device when none is marked", () => {
    expect(defaultAudioDeviceId([usb, headset])).toBe("usb-1");
  });

  it("is null with no devices", () => {
    expect(defaultAudioDeviceId([])).toBeNull();
  });
});

describe("micDeviceConnected", () => {
  it("is true only when the preferred mic is in the device list", () => {
    expect(micDeviceConnected(options(), [builtIn, usb])).toBe(true);
    expect(micDeviceConnected(options(), [builtIn])).toBe(false);
  });

  it("is false when no mic is preferred", () => {
    expect(micDeviceConnected(options({ micDeviceId: null }), [builtIn, usb])).toBe(false);
    expect(micDeviceConnected(options({ micDeviceId: "" }), [{ ...usb, id: "" }])).toBe(false);
  });
});

describe("resolveAudioOptions", () => {
  it("uses the preferred mic when it is connected", () => {
    const preferred = options();
    expect(resolveAudioOptions(preferred, [builtIn, usb])).toEqual(preferred);
  });

  it("records with the system default when the preferred mic is unplugged", () => {
    expect(resolveAudioOptions(options(), [builtIn])).toEqual(options({ micDeviceId: null }));
  });

  it("drops the mic id when the mic is off, and keeps the other settings", () => {
    const resolved = resolveAudioOptions(options({ includeMic: false, reduceNoise: false }), [builtIn, usb]);
    expect(resolved).toEqual({ includeSystemAudio: true, includeMic: false, micDeviceId: null, reduceNoise: false });
  });

  it("never rewrites the saved preference", () => {
    const preferred = options();
    resolveAudioOptions(preferred, []);
    resolveAudioOptions({ ...preferred, includeMic: false }, []);
    expect(preferred.micDeviceId).toBe("usb-1");
  });

  it("selects the preferred mic again as soon as it is back", () => {
    const preferred = options();
    expect(resolveAudioOptions(preferred, [builtIn]).micDeviceId).toBeNull();
    expect(resolveAudioOptions(preferred, [builtIn, usb]).micDeviceId).toBe("usb-1");
  });
});

describe("disconnectedMicDeviceId", () => {
  it("names the preferred mic when it is on and unplugged", () => {
    expect(disconnectedMicDeviceId(options(), [builtIn])).toBe("usb-1");
  });

  it("is null when the preferred mic is connected", () => {
    expect(disconnectedMicDeviceId(options(), [builtIn, usb])).toBeNull();
  });

  it("is null when the mic is off or none is preferred", () => {
    expect(disconnectedMicDeviceId(options({ includeMic: false }), [builtIn])).toBeNull();
    expect(disconnectedMicDeviceId(options({ micDeviceId: null }), [builtIn])).toBeNull();
  });
});

describe("micDeviceIdForCheck", () => {
  it("is null when the mic is off", () => {
    expect(micDeviceIdForCheck(options({ includeMic: false }), [builtIn, usb])).toBeNull();
  });

  it("checks the preferred mic when it is connected", () => {
    expect(micDeviceIdForCheck(options(), [builtIn, usb])).toBe("usb-1");
  });

  it("checks the default device by its real id when the preferred mic is unplugged or unset", () => {
    expect(micDeviceIdForCheck(options(), [headset, builtIn])).toBe("builtin");
    expect(micDeviceIdForCheck(options({ micDeviceId: null }), [headset, builtIn])).toBe("builtin");
  });

  it("is null when there is no device to check", () => {
    expect(micDeviceIdForCheck(options(), [])).toBeNull();
  });
});
