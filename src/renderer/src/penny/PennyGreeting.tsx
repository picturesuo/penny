import * as m from "@shared/i18n/messages.generated";
import { drawsInfinitaryStage } from "@shared/pennyStage";
import { StageGreeting } from "../app/StageGreeting";
import "./penny.css";

/** Until the first message is sent, the home asks the first open's question over the message box. */
export function PennyGreeting() {
  if (drawsInfinitaryStage()) return <StageGreeting />;
  return (
    <p className="penny-greeting" data-stage-greeting="">
      {m.pennyOpenAsk()}
    </p>
  );
}
