import * as m from "@shared/i18n/messages.generated";
import { drawsInfinitaryStage } from "@shared/pennyStage";
import { memo } from "react";
import appIcon from "../../../../penny/assets/app-icon.svg";
import { HomeMate, useListening } from "../app/HomeMate";
import { useCardUp } from "../app/LastTurn";
import { useShellStore } from "../app/store";
import "./penny.css";

// The painted ball alone, without the icon's paper tile. The file has no size of
// its own, so CSS cannot crop it (object-view-box does nothing); its address can.
const BALL = `${appIcon}#svgView(viewBox(127,127,766,766))`;

/**
 * Penny's icon at the head of the home, where Infinitary's stage draws the
 * first mate and its crew. It still says the first mate's state to a screen
 * reader, and steps behind a card as the stage does.
 */
export const PennyStage = memo(function PennyStage() {
  return drawsInfinitaryStage() ? <HomeMate /> : <PennyMark />;
});

function PennyMark() {
  const behindCards = useCardUp();
  const listening = useListening();
  const busy = useShellStore((s) => s.firstmateBusy);
  const state = busy ? "working" : listening ? "listening" : "idle"; // i18n-exempt: the state names the stage's own label takes
  return (
    <div
      className="penny-mark"
      data-penny-mark=""
      data-behind-cards={behindCards}
      role="img"
      aria-label={m.crewFirstmateLabel({ state })}
    >
      <img src={BALL} alt="" draggable={false} />
    </div>
  );
}
