import './styles/TimingComponent.css';
import type { TimingFeedback } from "./interfaces/timing";
import { timingPoints } from './interfaces/scoring';
export default function TimingComponent({ feedback }: { feedback: TimingFeedback | null }){

    return(
      <div className="timing-indicator" data-judgment={feedback?.judgment} role="status" aria-live="polite" aria-atomic="true">
        <span key={feedback?.sequence ?? 0}>{feedback?.judgment ? feedback.judgment + " " + timingPoints[feedback.judgment] + "pts" : "Timing"}</span>
      </div>
    )
}
