import { useCallback, useEffect, useState } from 'react';

/**
 * Hash routing keeps the phone's back gesture and the browser back button
 * working without pulling in a router dependency.
 */
export type Route =
  | { name: 'home' }
  | { name: 'ledger' }
  | { name: 'cards' }
  | { name: 'settings' }
  | { name: 'add' }
  | { name: 'edit'; id: string }
  | { name: 'card'; id: string }
  | { name: 'person'; id: string }
  | { name: 'settle'; id: string };

function parse(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0];
  const [head, id] = path.split('/');
  switch (head) {
    case '':
    case 'home':
      return { name: 'home' };
    case 'ledger':
      return { name: 'ledger' };
    case 'cards':
      return { name: 'cards' };
    case 'settings':
      return { name: 'settings' };
    case 'add':
      return { name: 'add' };
    case 'edit':
      return id ? { name: 'edit', id } : { name: 'ledger' };
    case 'card':
      return id ? { name: 'card', id } : { name: 'cards' };
    case 'person':
      return id ? { name: 'person', id } : { name: 'cards' };
    case 'settle':
      return id ? { name: 'settle', id } : { name: 'cards' };
    default:
      return { name: 'home' };
  }
}

export function href(route: Route): string {
  switch (route.name) {
    case 'edit':
    case 'card':
    case 'person':
    case 'settle':
      return `#/${route.name}/${route.id}`;
    default:
      return `#/${route.name}`;
  }
}

export function useRoute(): { route: Route; go: (r: Route) => void; replace: (r: Route) => void; back: () => void } {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));

  useEffect(() => {
    const onHash = () => setRoute(parse(window.location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = useCallback((r: Route) => {
    window.location.hash = href(r);
  }, []);

  const replace = useCallback((r: Route) => {
    const url = `${window.location.pathname}${window.location.search}${href(r)}`;
    window.history.replaceState(null, '', url);
    setRoute(r);
  }, []);

  const back = useCallback(() => {
    if (window.history.length > 1) window.history.back();
    else window.location.hash = href({ name: 'home' });
  }, []);

  return { route, go, replace, back };
}

export const TABS = ['home', 'ledger', 'cards', 'settings'] as const;
