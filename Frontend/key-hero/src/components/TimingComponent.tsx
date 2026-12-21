import './styles/TimingComponent.css';
import type { TimingFeedback } from "./interfaces/timing";
export default function TimingComponent({ feedback }: { feedback: TimingFeedback | null }){

    return(
      <div className="timing-indicator" data-judgment={feedback?.judgment} role="status" aria-live="polite" aria-atomic="true">
        <span key={feedback?.sequence ?? 0}>{feedback?.judgment ?? "Timing"}</span>
      </div>
    )
}
