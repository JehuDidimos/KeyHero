import "./styles/SessionStats.css";

interface SessionStatsProps {
  correct: number;
  wrong: number;
  missed: number;
  points: number;
  id?: string;
  label?: string;
  announceAttempts?: boolean;
}

export default function SessionStats({ correct, wrong, missed, points, id, label, announceAttempts = false }: SessionStatsProps) {
  const attempts = correct + wrong;
  const resolved = attempts + missed;
  const accuracy = resolved ? Math.round(correct / resolved * 100) : 100;
  return <div className="stats" id={id} role="status" aria-label={label}>
    <div><strong>{accuracy}<small>%</small></strong><span>accuracy</span></div>
    <div><strong>{points}</strong><span>Points</span></div>

    {announceAttempts && <span className="visually-hidden">{attempts} attempted</span>}
  </div>;
}
