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

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, worker) {
      setRegistration(worker);
    },
  });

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

  return (
    <Snackbar
      open={needRefresh}
      anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      message={t('settingsUpdateAvailable')}
      action={
        <IconButton
          color="inherit"
          aria-label={t('settingsUpdateAvailable')}
          onClick={() => updateServiceWorker(true)}
        >
          <RefreshIcon />
        </IconButton>
      }
    />
  );
};

export default UpdateController;
