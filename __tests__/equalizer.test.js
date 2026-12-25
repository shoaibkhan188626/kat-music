import {
  EQ_PRESETS,
  isValidPreset,
  normalizePreset,
  getPresetLabel,
  createEqualizerController,
} from "../src/services/equalizer";

describe("Aurelia equalizer controller", () => {
  test("exposes five unique supported presets", () => {
    expect(EQ_PRESETS).toHaveLength(5);

    expect(
      new Set(EQ_PRESETS.map(preset => preset.id)).size,
    ).toBe(5);
  });

  test("validates supported preset identifiers", () => {
    expect(isValidPreset("bass")).toBe(true);
    expect(isValidPreset("invalid")).toBe(false);
    expect(isValidPreset(null)).toBe(false);
  });

  test("normalizes invalid saved presets", () => {
    expect(normalizePreset("unknown")).toBe("flat");
    expect(normalizePreset("vocal")).toBe("vocal");
  });

  test("provides user-friendly preset labels", () => {
    expect(getPresetLabel("bass")).toBe("Deep Bass");
    expect(getPresetLabel("invalid")).toBe("Original");
  });

  test("detects unavailable native equalizer", async () => {
    const controller = createEqualizerController(null);

    expect(controller.isSupported()).toBe(false);

    await expect(
      controller.applyPreset("flat"),
    ).rejects.toThrow("unavailable");
  });

  test("applies valid presets through the native module", async () => {
    const native = {
      setEqPreset: jest.fn().mockResolvedValue(true),
    };

    const controller = createEqualizerController(native);

    await expect(
      controller.applyPreset("bass"),
    ).resolves.toBe("bass");

    expect(native.setEqPreset).toHaveBeenCalledWith("bass");
    expect(controller.getAppliedPreset()).toBe("bass");
  });

  test("rejects unsupported preset identifiers", async () => {
    const native = {
      setEqPreset: jest.fn(),
    };

    const controller = createEqualizerController(native);

    await expect(
      controller.applyPreset("unknown"),
    ).rejects.toThrow("Unknown equalizer preset");

    expect(native.setEqPreset).not.toHaveBeenCalled();
  });

  test("serializes overlapping preset operations", async () => {
    let release;
    const calls = [];

    const native = {
      setEqPreset: jest.fn(async preset => {
        calls.push(preset);

        if (preset === "bass") {
          await new Promise(resolve => {
            release = resolve;
          });
        }
      }),
    };

    const controller = createEqualizerController(native);

    const first = controller.applyPreset("bass");
    const second = controller.applyPreset("vocal");

    await Promise.resolve();

    expect(calls).toEqual(["bass"]);
    expect(controller.isBusy()).toBe(true);

    release();

    await Promise.all([first, second]);

    expect(calls).toEqual(["bass", "vocal"]);
    expect(controller.getAppliedPreset()).toBe("vocal");
    expect(controller.isBusy()).toBe(false);
  });

  test("invalidates applied state after native failure", async () => {
    const native = {
      setEqPreset: jest.fn()
        .mockResolvedValueOnce(true)
        .mockRejectedValueOnce(new Error("EQ failed")),
    };

    const controller = createEqualizerController(native);

    await controller.applyPreset("flat");

    await expect(
      controller.applyPreset("bass"),
    ).rejects.toThrow("EQ failed");

    expect(controller.getAppliedPreset()).toBeNull();
    expect(controller.isBusy()).toBe(false);
  });

  test("recovers after a rejected native operation", async () => {
    const native = {
      setEqPreset: jest.fn()
        .mockRejectedValueOnce(new Error("Temporary failure"))
        .mockResolvedValueOnce(true),
    };

    const controller = createEqualizerController(native);

    await expect(
      controller.applyPreset("bass"),
    ).rejects.toThrow();

    await expect(
      controller.applyPreset("flat"),
    ).resolves.toBe("flat");

    expect(controller.getAppliedPreset()).toBe("flat");
  });

  test("rejects explicit native failure responses", async () => {
    const native = {
      setEqPreset: jest.fn()
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce({ success: false }),
    };

    const controller = createEqualizerController(native);

    await expect(
      controller.applyPreset("bass"),
    ).rejects.toThrow("rejected preset");

    await expect(
      controller.applyPreset("vocal"),
    ).rejects.toThrow("rejected preset");
  });

  test("waits for all pending equalizer operations", async () => {
    const native = {
      setEqPreset: jest.fn().mockResolvedValue(true),
    };

    const controller = createEqualizerController(native);

    const first = controller.applyPreset("bass");
    const second = controller.applyPreset("live");

    await controller.waitForIdle();
    await Promise.all([first, second]);

    expect(controller.isBusy()).toBe(false);
    expect(controller.getAppliedPreset()).toBe("live");
  });
});