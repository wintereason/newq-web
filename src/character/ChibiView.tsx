import type { AnimationLevel, Chibi } from "./config";
import type { ChibiPose } from "./chibiPose";
import hoodie from "../../assets/chibis/hoodie-boy.webp";
import ribbon from "../../assets/chibis/ribbon-girl.webp";
import tie from "../../assets/chibis/tie-boy.webp";
import silver from "../../assets/chibis/silver-haired-girl.webp";
import classroomHoodie from "../../assets/classroom-chibis/hoodie-boy.webp";
import classroomRibbon from "../../assets/classroom-chibis/ribbon-girl.webp";
import classroomTie from "../../assets/classroom-chibis/tie-boy.webp";
import classroomSilver from "../../assets/classroom-chibis/silver-haired-girl.webp";
import "../styles/chibi.css";

const sheets = { "hoodie-boy": hoodie, "ribbon-girl": ribbon, "tie-boy": tie, "silver-haired-girl": silver };
const classroomSheets = { "hoodie-boy": classroomHoodie, "ribbon-girl": classroomRibbon, "tie-boy": classroomTie, "silver-haired-girl": classroomSilver };
const positions: Record<ChibiPose, string> = {
  rest: "0% 0%", listen: "50% 0%", think: "100% 0%", gesture: "100% 50%",
  concern: "0% 100%", smile: "50% 100%", surprise: "100% 100%",
};

export function ChibiView({ chibi, pose = "rest", motion = "full", highDetail = false }: {
  chibi: Chibi;
  pose?: ChibiPose;
  motion?: AnimationLevel;
  highDetail?: boolean;
}) {
  return <span aria-hidden="true" className="chibi" data-motion={motion}>
    <span key={pose} className="chibi-pose" style={{ backgroundImage: `url("${(highDetail ? classroomSheets : sheets)[chibi]}")`, backgroundPosition: positions[pose] }} />
  </span>;
}
