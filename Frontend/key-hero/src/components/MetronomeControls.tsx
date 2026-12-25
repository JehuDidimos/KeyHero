import { useId } from "react";
import "./styles/MetronomeControls.css";

interface MetronomeControlsProps {
  bpm: number;
  enabled: boolean;
  starting: boolean;
  volume: number;
  error: string;
  onToggle: () => void;
  onVolumeChange: (volume: number) => void;
}

export default function MetronomeControls({
  bpm,
  enabled,
  starting,
  volume,
  error,
  onToggle,
  onVolumeChange,
}: MetronomeControlsProps) {
  const volumeId = useId();
  return (
    <div className="metronome-controls">
      <button
        type="button"
        aria-pressed={enabled}
        onClick={onToggle}
        disabled={starting}
      >
        {starting ? "Starting…" : `Metronome ${enabled ? "on" : "off"}`}
      </button>
      <span>{bpm} BPM · kick · accent on beat 4</span>
      <label htmlFor={volumeId}>Volume {Math.round(volume * 100)}%</label>
      <input
        id={volumeId}
        type="range"
        min="0"
        max="100"
        step="1"
        value={Math.round(volume * 100)}
        onChange={(event) =>
          onVolumeChange(Number(event.currentTarget.value) / 100)
        }
      />
      {error && (
        <span className="metronome-error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
