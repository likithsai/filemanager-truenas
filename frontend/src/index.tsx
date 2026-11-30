import ReactDOM from 'react-dom/client';
import App from './App';
import './tailwind.generated.css';

const container = document.getElementById('root');
if (!container) {
  throw new Error('Root element was not found');
}

const root = ReactDOM.createRoot(container);
root.render(<App />);
