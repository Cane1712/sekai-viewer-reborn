import type { Live2DController } from "../Live2DController.js";
import type { LayoutData, Snippet } from "../../../model/scenario-types.js";
import {
  CharacterLayoutType,
  CharacterLayoutPosition,
  CharacterLayoutMoveSpeedType,
  SnippetAction
} from "../../../model/scenario-types.js";

/** The game lays models out on a 1920×1080 base screen, origin at its centre. */
const BASE_WIDTH = 1920;
const BASE_HEIGHT = 1080;
/** How far the Over (left/right) and Under (below) sides stand from the centre. */
const OVER_X = BASE_WIDTH / 2 + 819.2;
const OVER_Y = BASE_HEIGHT / 2 + 819.2;
/** Appear fades a model in over 0.1 s; Clear fades it out over 0.1 s. */
const FADE_MS = 100;
/** Appear on a model already shown moves it to its side over 0.2 s. */
const APPEAR_MOVE_MS = 200;
/** The game's shake strength unit is not confirmed: one unit is taken as 10 base pixels. */
const SHAKE_STRENGTH_PX = 10;

/** A side's offset from the screen centre in base pixels, y downward. */
function side_offset(
  side: CharacterLayoutPosition,
  layout_mode: "normal" | "three_models"
): [number, number] {
  const near = layout_mode === "three_models" ? 550 : 350;
  switch (side) {
    case CharacterLayoutPosition.Left:
    case CharacterLayoutPosition.LeftInside:
      return [-near, 0];
    case CharacterLayoutPosition.Right:
    case CharacterLayoutPosition.RightInside:
      return [near, 0];
    case CharacterLayoutPosition.LeftOver:
      return [-OVER_X, 0];
    case CharacterLayoutPosition.RightOver:
      return [OVER_X, 0];
    case CharacterLayoutPosition.LeftUnder:
    case CharacterLayoutPosition.LeftInsideUnder:
      return [-near, OVER_Y];
    case CharacterLayoutPosition.CenterUnder:
      return [0, OVER_Y];
    case CharacterLayoutPosition.RightUnder:
    case CharacterLayoutPosition.RightInsideUnder:
      return [near, OVER_Y];
    default:
      return [0, 0];
  }
}

/**
 * Stage position ([x, y] as fractions of the stage, y downward) of a layout side, as the game
 * places it: Left/Right ±350 base px (±550 in three-models mode), Over sides off screen to the
 * left/right, Under sides below the screen. `offset` is in base pixels.
 */
export function side_to_position(
  side: CharacterLayoutPosition,
  offset: number,
  layout_mode: "normal" | "three_models"
): [number, number] {
  const [x, y] = side_offset(side, layout_mode);
  return [0.5 + (x + offset) / BASE_WIDTH, 0.5 + y / BASE_HEIGHT];
}

/** The game's move time: Normal 0.5 s, Fast 0.33 s, Slow 0.75 s. */
export function move_speed(t: CharacterLayoutMoveSpeedType) {
  switch (t) {
    case CharacterLayoutMoveSpeedType.Fast:
      return 330;
    case CharacterLayoutMoveSpeedType.Slow:
      return 750;
    default:
      return 500;
  }
}

/**
 * When a Clear starts its fade: 75 ms in when the model stays on its side, else halfway through
 * the move less 100 ms, so the model fades out while still moving.
 */
export function hide_delay(detail: LayoutData) {
  return detail.SideFrom === detail.SideTo ? 75 : 0.5 * move_speed(detail.MoveSpeedType) - 100;
}

/** The game's character shake per move speed (as it codes it, Fast is the longest). */
function shake_params(t: CharacterLayoutMoveSpeedType) {
  switch (t) {
    case CharacterLayoutMoveSpeedType.Fast:
      return { duration: 750, strength: 3 };
    case CharacterLayoutMoveSpeedType.Slow:
      return { duration: 250, strength: 1 };
    default:
      return { duration: 500, strength: 2 };
  }
}

export default async function action_layout(controller: Live2DController, action: Snippet) {
  const action_detail = controller.scenarioData.LayoutData[action.ReferenceIndex];
  controller.layers.telop.hide(500).catch((error: unknown) => {
    controller.logger.warn(
      "Live2DController",
      "Character layout telop hide failed:",
      action,
      error
    );
  });
  const live2d = controller.layers.live2d;
  const layout_mode = live2d.layout_mode;
  switch (action_detail.Type) {
    case CharacterLayoutType.Motion:
      {
        controller.logger.log("Live2DController", "CharacterLayout/Motion", action, action_detail);
        const costume = controller.live2d_get_costume(action_detail.Character2dId)!;
        // Step 1: Apply motions and expressions.
        const motion = controller.apply_live2d_motion(
          costume,
          action_detail.MotionName,
          action_detail.FacialName
        );
        // (Same time) A mover comes to the front and moves to its SideTo position.
        live2d.arrange_depth(costume, action_detail.DepthType, true);
        const to = side_to_position(action_detail.SideTo, action_detail.SideToOffsetX, layout_mode);
        const move = live2d.move(costume, undefined, to, move_speed(action_detail.MoveSpeedType));

        await move;
        await motion;
      }
      break;
    case CharacterLayoutType.Appear:
      {
        controller.logger.log("Live2DController", "CharacterLayout/Appear", action, action_detail);
        // update CostumeType
        let costume = "";
        if (action_detail.CostumeType !== "") {
          costume = controller.live2d_set_costume(
            action_detail.Character2dId,
            action_detail.CostumeType
          );
        } else {
          costume = controller.live2d_get_costume(action_detail.Character2dId)!;
        }
        const from = side_to_position(
          action_detail.SideFrom,
          action_detail.SideFromOffsetX,
          layout_mode
        );
        const to = side_to_position(action_detail.SideTo, action_detail.SideToOffsetX, layout_mode);
        const shown = live2d.find(costume)?.live2DInfo.hidden === false;
        // A Clear running in parallel waits on this promise before hiding.
        const appearing = (async () => {
          if (shown) {
            // Already on stage: Appear only moves the model to its SideTo position.
            const motion = controller.apply_live2d_motion(
              costume,
              action_detail.MotionName,
              action_detail.FacialName
            );
            live2d.arrange_depth(costume, action_detail.DepthType, true);
            await live2d.move(costume, undefined, to, APPEAR_MOVE_MS);
            await motion;
            return;
          }
          // Step 1: Apply motions and expressions. (To get the finish pose.)
          await controller.apply_live2d_motion(
            costume,
            action_detail.MotionName,
            action_detail.FacialName,
            true
          );
          // Step 2: Show at the front. (after motion finished)
          live2d.arrange_depth(costume, action_detail.DepthType, true);
          const show = live2d.show_model(costume, FADE_MS);
          // (Same time) Move from SideFrom position to SideTo position or at SideFrom position.
          let move;
          if (from[0] === to[0] && from[1] === to[1]) {
            live2d.set_position(costume, from);
          } else {
            move = live2d.move(costume, from, to, move_speed(action_detail.MoveSpeedType));
          }
          // (Same time) Apply the same motions and expressions again.
          // This pose update runs in the background with the entrance animation,
          // as it did previously; report failures without delaying the action.
          controller.animate
            .delay(10)
            .then(() =>
              controller.apply_live2d_motion(
                costume,
                action_detail.MotionName,
                action_detail.FacialName
              )
            )
            .catch((error: unknown) => {
              controller.logger.warn(
                "Live2DController",
                "Character appearance motion failed:",
                action,
                error
              );
            });
          await show;
          await move;
        })();
        controller.live2d_track_appear(action_detail.Character2dId, appearing);
        await appearing;
      }
      break;
    case CharacterLayoutType.Clear:
      {
        controller.logger.log("Live2DController", "CharacterLayout/Clear", action, action_detail);
        const costume = controller.live2d_get_costume(action_detail.Character2dId)!;
        // Wait for an Appear that is still running.
        await controller.live2d_wait_appeared(action_detail.Character2dId);
        live2d.arrange_depth(costume, action_detail.DepthType);
        // Move from SideFrom position to SideTo position or not move, and fade out meanwhile.
        const from = side_to_position(
          action_detail.SideFrom,
          action_detail.SideFromOffsetX,
          layout_mode
        );
        const to = side_to_position(action_detail.SideTo, action_detail.SideToOffsetX, layout_mode);
        const move =
          from[0] === to[0] && from[1] === to[1]
            ? undefined
            : live2d.move(costume, from, to, move_speed(action_detail.MoveSpeedType));
        const hide = controller.animate
          .delay(controller.animate.scaled(hide_delay(action_detail)))
          .then(() => live2d.hide_model(costume, FADE_MS));
        await Promise.all([move, hide]);
      }
      break;
    case CharacterLayoutType.ShakeX:
    case CharacterLayoutType.ShakeY:
      {
        controller.logger.log("Live2DController", "CharacterLayout/Shake", action, action_detail);
        const costume = controller.live2d_get_costume(action_detail.Character2dId)!;
        const { duration, strength } = shake_params(action_detail.MoveSpeedType);
        const axis = action_detail.Type === CharacterLayoutType.ShakeX ? "x" : "y";
        const stage = axis === "x" ? BASE_WIDTH : BASE_HEIGHT;
        await live2d.shake_model(costume, axis, duration, (strength * SHAKE_STRENGTH_PX) / stage);
      }
      break;
    case CharacterLayoutType.Layer:
      {
        controller.logger.log("Live2DController", "CharacterLayout/Layer", action, action_detail);
        const costume = controller.live2d_get_costume(action_detail.Character2dId)!;
        live2d.arrange_depth(costume, action_detail.DepthType);
      }
      break;
    default: {
      const message = `${SnippetAction[action.Action]}/${
        CharacterLayoutType[action_detail.Type] ?? `#${action_detail.Type}`
      } not implemented!`;
      controller.logger.warn("Live2DController", message, action, action_detail);
      controller.events.emit("warn", message);
    }
  }
}
