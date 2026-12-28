import { useEffect, useSyncExternalStore } from 'react';
import { getUpdateState, lookForUpdate, subscribeToUpdates, updateNow, type UpdateState } from './updates';

export const useUpdateState = () => useSyncExternalStore(subscribeToUpdates, getUpdateState);

function describe({ status, saved, progress, playing }: UpdateState): string {
  const count = progress ? `, ${progress.got} of ${progress.of} files` : '';
  switch (status) {
    case 'dev':
      return 'Not a published build';
    case 'checking':
      return 'Checking for updates…';
    case 'latest':
      return saved ? 'Latest version, works offline' : 'Latest version';
    case 'saving':
      return `Saving for offline use${count}`;
    case 'downloading':
      return `Downloading a newer build${count}`;
    case 'ready':
      return playing ? 'Newer build ready, waiting for the music to stop' : 'Newer build ready';
    case 'offline':
      return saved ? 'No connection, playing from this device' : "Couldn't check for updates";
  }
}

/** The build number, whether it is the latest, and the button that moves to a newer one. */
export function BuildLabel() {
  const state = useUpdateState();
  useEffect(() => void lookForUpdate(), []);
  const { build, status, playing } = state;
  const day = build && new Date(build.at).toLocaleDateString([], { month: 'short', day: 'numeric' });
  return (
    <div className="build-label" role="status">
      <span className="build-number">{build ? `Build ${build.n}, ${day}` : 'Development build'}</span>
      <span className={`build-status ${status}`}>{describe(state)}</span>
      {status === 'ready' && !playing && (
        <button type="button" className="btn btn-sm btn-primary" onClick={updateNow}>
          Update now
        </button>
      )}
    </div>
  );
}

/** A small mark for the button that leads to the build label, shown when a newer build waits. */
export function UpdateDot() {
  return useUpdateState().status === 'ready' ? <span className="update-dot" aria-label="Newer build ready" /> : null;
}
