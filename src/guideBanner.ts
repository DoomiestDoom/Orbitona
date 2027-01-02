import { mountBanner, watchConnection } from './advertising';
import './supportBanner.css';

const container = document.getElementById('guide-placement')!;
let dispose: (() => void) | undefined;
function render() {
  dispose?.();
  dispose = mountBanner(container, 'guide');
}
watchConnection(render);
render();
