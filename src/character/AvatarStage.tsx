import { ChibiView } from "./ChibiView";
import { chibiPose } from "./chibiPose";
import type { CharacterPrefs } from "./config";
import type { ExpressionId } from "./face";
import { SpeechCloud, type Cloud } from "./SpeechCloud";

/** NewQ's avatar (whichever the user chose) with its speech cloud. A reusable stage for any screen that makes NewQ talk. */
export function AvatarStage({ character, expression, cloud, className, highDetail }: {
  character: CharacterPrefs;
  expression: ExpressionId;
  cloud: Cloud | null;
  className?: string;
  highDetail?: boolean;
}) {
  return (
    <div className={`avatar-stage${className ? " " + className : ""}`} aria-label="NewQ, your teacher">
      <ChibiView chibi={character.chibi} pose={chibiPose(expression, true)} motion={character.animation} highDetail={highDetail} />
      <SpeechCloud cloud={cloud} className="stage-cloud" />
    </div>
  );
}
