import type { ExpressionId } from "./face";

export type ChibiPose = "rest" | "listen" | "think" | "gesture" | "concern" | "smile" | "surprise";

export function chibiPose(expression: ExpressionId, verifiedResult = false): ChibiPose {
  switch (expression) {
    case "listening": return "listen";
    case "thinking": return "think";
    case "speaking": case "serious": return "gesture";
    case "confused": case "worried": case "sad": case "apologetic": case "warning": case "error": case "angry":
      return "concern";
    case "surprised": return "surprise";
    case "happy": case "excited": case "wink": return verifiedResult ? "smile" : "rest";
    default: return "rest";
  }
}
