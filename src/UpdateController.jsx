import { useEffect, useState } from 'react';
import { Snackbar, IconButton } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useSelector } from 'react-redux';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useTranslation } from './common/components/LocalizationProvider';

// Based on https://vite-pwa-org.netlify.app/frameworks/react.html
const UpdateController = () => {
  const t = useTranslation();

  const swUpdateInterval = useSelector(
    (state) => state.session.server?.attributes?.serviceWorkerUpdateInterval ?? 3600000,
  );
  const [registration, setRegistration] = useState();
  const [waitingWorker, setWaitingWorker] = useState(null);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, worker) {
      setRegistration(worker);
    },
  });

  useEffect(() => {
    if (!registration) return undefined;

    let installing;
    const checkWaiting = () => setWaitingWorker(registration.waiting);
    const trackInstallation = () => {
      installing?.removeEventListener('statechange', checkWaiting);
      installing = registration.installing;
      installing?.addEventListener('statechange', checkWaiting);
      checkWaiting();
    };
    registration.addEventListener('updatefound', trackInstallation);
    trackInstallation();
    return () => {
      registration.removeEventListener('updatefound', trackInstallation);
      installing?.removeEventListener('statechange', checkWaiting);
    };
  }, [registration]);

  useEffect(() => {
    if (!registration || !(swUpdateInterval > 0)) {
      return undefined;
    }
    const interval = setInterval(() => {
      if (!registration.installing && navigator.onLine) {
        // The next scheduled check can recover from an offline or transient failure.
        registration.update().catch(() => {});
      }
    }, swUpdateInterval);
    return () => clearInterval(interval);
  }, [registration, swUpdateInterval]);

  const applyUpdate = () => {
    if (needRefresh) {
      updateServiceWorker(true);
    } else if (registration?.waiting) {
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), {
        once: true,
      });
      registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  };

  return (
    <Snackbar
      open={needRefresh || Boolean(waitingWorker)}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      message={t('settingsUpdateAvailable')}
      action={
        <IconButton color="inherit" aria-label={t('settingsUpdateAvailable')} onClick={applyUpdate}>
          <RefreshIcon />
        </IconButton>
      }
    />
  );
};

export default UpdateController;
