import { render } from 'preact';
import { App } from './ui/App';
import './ui/styles.css';
import './ui/look.css';

const mount = document.getElementById('app');
if (!mount) throw new Error('Missing #app mount element');
render(<App />, mount);
