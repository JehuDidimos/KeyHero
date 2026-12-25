import "./styles/GameHeader.css";

export default function GameHeader() {
  return (
    <header className="practice-header">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          k<span>h</span>
        </span>
        <div>
          <h1>keyhero</h1>
          <p>find your flow</p>
        </div>
      </div>
      <span className="header-note">a little deeper with every keystroke</span>
    </header>
  );
}
