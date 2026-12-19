import { describe, expect, it, vi } from "vitest";
import type { Live2DController } from "../Live2DController.js";
import type { LayoutData, Snippet } from "../../../model/scenario-types.js";
import {
  CharacterLayoutDepthType,
  CharacterLayoutMoveSpeedType,
  CharacterLayoutPosition,
  CharacterLayoutType,
  SnippetAction,
  SnippetProgressBehavior
} from "../../../model/scenario-types.js";
import action_layout, { hide_delay, move_speed, side_to_position } from "./character_layout.js";

const Side = CharacterLayoutPosition;
const OVER_X = (960 + 819.2) / 1920;
const OVER_Y = (540 + 819.2) / 1080;

function layout(overrides: Partial<LayoutData>): LayoutData {
  return {
    Type: CharacterLayoutType.Motion,
    SideFrom: Side.Center,
    SideFromOffsetX: 0,
    SideTo: Side.Center,
    SideToOffsetX: 0,
    DepthType: CharacterLayoutDepthType.None,
    Character2dId: 1,
    CostumeType: "",
    MotionName: "",
    FacialName: "",
    MoveSpeedType: CharacterLayoutMoveSpeedType.Normal,
    ...overrides
  };
}

const snippet: Snippet = {
  Action: SnippetAction.CharacterLayout,
  ProgressBehavior: SnippetProgressBehavior.WaitUnitilFinished,
  ReferenceIndex: 0,
  Delay: 0
};

function createController(detail: LayoutData) {
  const live2d = {
    layout_mode: "normal" as const,
    find: vi.fn(() => undefined),
    arrange_depth: vi.fn(),
    move: vi.fn(async () => {}),
    hide_model: vi.fn(async () => {}),
    shake_model: vi.fn(async () => {})
  };
  const controller = {
    scenarioData: { LayoutData: [detail] },
    logger: { log: vi.fn(), warn: vi.fn() },
    events: { emit: vi.fn() },
    layers: { telop: { hide: vi.fn(async () => {}) }, live2d },
    animate: { delay: vi.fn(async () => {}), scaled: vi.fn((ms: number) => ms / 2) },
    live2d_get_costume: vi.fn(() => "costume-a"),
    live2d_wait_appeared: vi.fn(async () => {}),
    apply_live2d_motion: vi.fn(async () => {})
  };
  return { controller: controller as unknown as Live2DController, live2d, raw: controller };
}

describe("character layout positions", () => {
  it("places the game's sides on its 1920×1080 base screen", () => {
    expect(side_to_position(Side.None, 0, "normal")).toEqual([0.5, 0.5]);
    expect(side_to_position(Side.Center, 0, "normal")).toEqual([0.5, 0.5]);
    expect(side_to_position(Side.Left, 0, "normal")[0]).toBeCloseTo(0.5 - 350 / 1920);
    expect(side_to_position(Side.LeftInside, 0, "normal")[0]).toBeCloseTo(0.5 - 350 / 1920);
    expect(side_to_position(Side.Right, 0, "normal")[0]).toBeCloseTo(0.5 + 350 / 1920);
    expect(side_to_position(Side.RightInside, 0, "three_models")[0]).toBeCloseTo(0.5 + 550 / 1920);
    expect(side_to_position(Side.Left, 0, "three_models")[0]).toBeCloseTo(0.5 - 550 / 1920);
    // Over sides stand off screen at the centre height.
    expect(side_to_position(Side.LeftOver, 0, "normal")).toEqual([0.5 - OVER_X, 0.5]);
    expect(side_to_position(Side.RightOver, 0, "three_models")).toEqual([0.5 + OVER_X, 0.5]);
    // Under sides stand below the screen at their horizontal counterpart.
    expect(side_to_position(Side.CenterUnder, 0, "normal")).toEqual([0.5, 0.5 + OVER_Y]);
    const leftUnder = side_to_position(Side.LeftInsideUnder, 0, "normal");
    expect(leftUnder[0]).toBeCloseTo(0.5 - 350 / 1920);
    expect(leftUnder[1]).toBeCloseTo(0.5 + OVER_Y);
    expect(side_to_position(Side.RightUnder, 0, "three_models")[0]).toBeCloseTo(0.5 + 550 / 1920);
    expect(side_to_position(Side.RightInsideUnder, 0, "normal")[1]).toBeCloseTo(0.5 + OVER_Y);
    expect(side_to_position(Side.LeftUnder, 0, "normal")[1]).toBeCloseTo(0.5 + OVER_Y);
    // The side offset is in base pixels.
    expect(side_to_position(Side.Center, 192, "normal")[0]).toBeCloseTo(0.6);
    expect(side_to_position(99 as CharacterLayoutPosition, 0, "normal")).toEqual([0.5, 0.5]);
  });

  it("uses the game's move times and Clear fade delays", () => {
    expect(move_speed(CharacterLayoutMoveSpeedType.Normal)).toBe(500);
    expect(move_speed(CharacterLayoutMoveSpeedType.Fast)).toBe(330);
    expect(move_speed(CharacterLayoutMoveSpeedType.Slow)).toBe(750);
    expect(move_speed(9 as CharacterLayoutMoveSpeedType)).toBe(500);

    expect(hide_delay(layout({ SideFrom: Side.Left, SideTo: Side.Left }))).toBe(75);
    expect(hide_delay(layout({ SideFrom: Side.Left, SideTo: Side.LeftOver }))).toBe(150);
    expect(
      hide_delay(
        layout({
          SideFrom: Side.Left,
          SideTo: Side.LeftOver,
          MoveSpeedType: CharacterLayoutMoveSpeedType.Slow
        })
      )
    ).toBe(275);
  });
});

describe("character layout actions", () => {
  it("brings a mover to the front and moves it linearly at its speed", async () => {
    const { controller, live2d } = createController(
      layout({
        SideTo: Side.Right,
        DepthType: CharacterLayoutDepthType.Back,
        MoveSpeedType: CharacterLayoutMoveSpeedType.Fast
      })
    );
    await action_layout(controller, snippet);
    expect(live2d.arrange_depth).toHaveBeenCalledWith(
      "costume-a",
      CharacterLayoutDepthType.Back,
      true
    );
    expect(live2d.move).toHaveBeenCalledWith(
      "costume-a",
      undefined,
      side_to_position(Side.Right, 0, "normal"),
      330
    );
  });

  it("moves a model that is already shown over 0.2 s on Appear", async () => {
    const { controller, live2d } = createController(
      layout({ Type: CharacterLayoutType.Appear, SideFrom: Side.Left, SideTo: Side.Right })
    );
    live2d.find.mockReturnValue({ live2DInfo: { hidden: false } } as never);
    const track = vi.fn();
    (controller as unknown as { live2d_track_appear: typeof track }).live2d_track_appear = track;
    await action_layout(controller, snippet);
    expect(live2d.move).toHaveBeenCalledWith(
      "costume-a",
      undefined,
      side_to_position(Side.Right, 0, "normal"),
      200
    );
    expect(live2d.arrange_depth).toHaveBeenCalledWith(
      "costume-a",
      CharacterLayoutDepthType.None,
      true
    );
    expect(track).toHaveBeenCalledWith(1, expect.any(Promise));
  });

  it("fades a model out 75 ms in when it stays on its side", async () => {
    const { controller, live2d, raw } = createController(
      layout({ Type: CharacterLayoutType.Clear, SideFrom: Side.Left, SideTo: Side.Left })
    );
    await action_layout(controller, snippet);
    expect(raw.live2d_wait_appeared).toHaveBeenCalledWith(1);
    expect(live2d.move).not.toHaveBeenCalled();
    // Skip mode scales the delay like the move.
    expect(raw.animate.scaled).toHaveBeenCalledWith(75);
    expect(raw.animate.delay).toHaveBeenCalledWith(37.5);
    expect(live2d.hide_model).toHaveBeenCalledWith("costume-a", 100);
  });

  it("shakes along the snippet's axis with the game's duration and strength", async () => {
    const x = createController(layout({ Type: CharacterLayoutType.ShakeX }));
    await action_layout(x.controller, snippet);
    expect(x.live2d.shake_model).toHaveBeenCalledWith("costume-a", "x", 500, 20 / 1920);

    const y = createController(
      layout({ Type: CharacterLayoutType.ShakeY, MoveSpeedType: CharacterLayoutMoveSpeedType.Fast })
    );
    await action_layout(y.controller, snippet);
    expect(y.live2d.shake_model).toHaveBeenCalledWith("costume-a", "y", 750, 30 / 1080);

    const slow = createController(
      layout({ Type: CharacterLayoutType.ShakeX, MoveSpeedType: CharacterLayoutMoveSpeedType.Slow })
    );
    await action_layout(slow.controller, snippet);
    expect(slow.live2d.shake_model).toHaveBeenCalledWith("costume-a", "x", 250, 10 / 1920);
  });

  it("applies only the depth for a Layer snippet", async () => {
    const { controller, live2d } = createController(
      layout({ Type: CharacterLayoutType.Layer, DepthType: CharacterLayoutDepthType.Front })
    );
    await action_layout(controller, snippet);
    expect(live2d.arrange_depth).toHaveBeenCalledWith("costume-a", CharacterLayoutDepthType.Front);
    expect(live2d.move).not.toHaveBeenCalled();
  });
});
