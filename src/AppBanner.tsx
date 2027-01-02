import { memo, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { mountBanner } from './advertising';
import './supportBanner.css';
import './appBanner.css';

// A native modal makes everything outside it inert. Keep the local support
// link in the active dialog's focus order, even with a second dialog open.
// Watch dialog state only, never the simulator's animation or text updates.
function useOpenDialog() {
  const [dialog, setDialog] = useState<HTMLDialogElement>();
  useLayoutEffect(() => {
    const update = () => {
      const open = document.querySelectorAll<HTMLDialogElement>('.app dialog[open]');
      setDialog(open[open.length - 1]);
    };
    const observer = new MutationObserver(update);
    observer.observe(document.getElementById('root')!, { attributes: true, subtree: true, attributeFilter: ['open'] });
    document.addEventListener('close', update, true);
    update();
    return () => {
      document.removeEventListener('close', update, true);
      observer.disconnect();
    };
  }, []);
  return dialog;
}

// Allow the standalone build to omit this entire dependency tree.
export const AppBanner = /* @__PURE__ */ memo(function AppBanner({ dock, ready }: { dock: boolean; ready: boolean }) {
  const container = useRef<HTMLElement>(null);
  const dialog = useOpenDialog();
  const allowGoogle = ready && dock && !dialog;
  useLayoutEffect(() => mountBanner(container.current!, 'simulator', allowGoogle), [allowGoogle, dialog]);
  return createPortal(
    <aside ref={container} className={'orbitona-banner' + (dock ? ' in-dock' : '')} />,
    dialog ?? document.body,
  );
});
