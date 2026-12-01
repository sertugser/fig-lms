import { Link } from 'react-router-dom';
import { AppearanceControls } from '../components/appearance-controls';

export default function Appearance() {
  return (
    <div className="appearance-page">
      <div>
        <h1>Appearance</h1>
        <p className="muted">Your choice is saved in this browser and applies at once.</p>
      </div>
      <div className="card">
        <AppearanceControls />
      </div>
      <p>
        <Link className="button secondary" to="/theme-preview">
          Open the theme preview
        </Link>
      </p>
    </div>
  );
}
