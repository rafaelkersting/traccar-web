import { Alert, Container } from '@mui/material';
import Loader from './Loader';
import { useAdministrator } from '../util/permissions';
import useAccessPermissions from '../util/useAccessPermissions';

const RequireAccess = ({ permission, administratorOnly = false, children }) => {
  const administrator = useAdministrator();
  const access = useAccessPermissions();
  const required = Array.isArray(permission) ? permission : [permission];

  if (!access.loaded) {
    return <Loader />;
  }
  if (access.error) {
    return (
      <Container maxWidth="sm" sx={{ py: 4 }}>
        <Alert severity="error">Não foi possível validar suas permissões de acesso.</Alert>
      </Container>
    );
  }
  if ((administratorOnly && !administrator) || !required.some((item) => access.can(item))) {
    return (
      <Container maxWidth="sm" sx={{ py: 4 }}>
        <Alert severity="warning">Você não possui permissão para acessar este módulo.</Alert>
      </Container>
    );
  }
  return children;
};

export default RequireAccess;
