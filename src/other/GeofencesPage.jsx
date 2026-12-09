import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { Divider, Typography, IconButton, Toolbar, Paper } from '@mui/material';
import Tooltip from '@mui/material/Tooltip';
import { makeStyles } from 'tss-react/mui';
import UploadFileIcon from '@mui/icons-material/UploadFile';
import RadioButtonUncheckedIcon from '@mui/icons-material/RadioButtonUnchecked';
import { useNavigate } from 'react-router-dom';
import MapView from '../map/core/MapView';
import MapCurrentLocation from '../map/MapCurrentLocation';
import MapGeofenceEdit from '../map/draw/MapGeofenceEdit';
import GeofencesList from './GeofencesList';
import { useTranslation } from '../common/components/LocalizationProvider';
import MapGeocoder from '../map/control/MapGeocoder';
import { errorsActions } from '../store';
import MapScale from '../map/MapScale';
import BackIcon from '../common/components/BackIcon';
import fetchOrThrow from '../common/util/fetchOrThrow';
import useAccessPermissions from '../common/util/useAccessPermissions';

const useStyles = makeStyles()((theme) => ({
  root: {
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
  },
  content: {
    flexGrow: 1,
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'row',
    [theme.breakpoints.down('sm')]: {
      flexDirection: 'column-reverse',
    },
  },
  drawer: {
    display: 'flex',
    flexDirection: 'column',
    [theme.breakpoints.up('sm')]: {
      width: theme.dimensions.drawerWidthDesktop,
    },
    [theme.breakpoints.down('sm')]: {
      height: theme.dimensions.drawerHeightPhone,
    },
  },
  mapContainer: {
    flexGrow: 1,
  },
  title: {
    flexGrow: 1,
  },
  fileInput: {
    display: 'none',
  },
}));

const GeofencesPage = () => {
  const { classes } = useStyles();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();
  const access = useAccessPermissions();

  const [selectedGeofenceId, setSelectedGeofenceId] = useState();
  const [circleStage, setCircleStage] = useState(null);
  const canCreate = access.can('geofence.create');

  const handleFile = (event) => {
    const files = Array.from(event.target.files);
    const [file] = files;
    const reader = new FileReader();
    reader.onload = async () => {
      const xml = new DOMParser().parseFromString(reader.result, 'text/xml');
      const segment = xml.getElementsByTagName('trkseg')[0];
      const coordinates = Array.from(segment.getElementsByTagName('trkpt'))
        .map((point) => `${point.getAttribute('lat')} ${point.getAttribute('lon')}`)
        .join(', ');
      const area = `LINESTRING (${coordinates})`;
      const newItem = { name: t('sharedGeofence'), area };
      try {
        const response = await fetchOrThrow('/api/geofences', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newItem),
        });
        const item = await response.json();
        navigate(`/settings/geofence/${item.id}`);
      } catch (error) {
        dispatch(errorsActions.push(error.message));
      }
    };
    reader.onerror = (event) => {
      dispatch(errorsActions.push(event.target.error));
    };
    reader.readAsText(file);
  };

  return (
    <div className={classes.root}>
      <div className={classes.content}>
        <Paper square className={classes.drawer}>
          <Toolbar>
            <IconButton edge="start" sx={{ mr: 2 }} onClick={() => navigate(-1)}>
              <BackIcon />
            </IconButton>
            <Typography variant="h6" className={classes.title}>
              {t('sharedGeofences')}
            </Typography>
            {canCreate && (
              <Tooltip title={t(circleStage ? 'sharedCancel' : 'geofenceDrawCircle')}>
                <IconButton
                  aria-label={t(circleStage ? 'sharedCancel' : 'geofenceDrawCircle')}
                  aria-pressed={Boolean(circleStage)}
                  onClick={() => setCircleStage(circleStage ? null : 'center')}
                >
                  <RadioButtonUncheckedIcon />
                </IconButton>
              </Tooltip>
            )}
            {canCreate && (
              <label htmlFor="upload-gpx">
                <input
                  accept=".gpx"
                  id="upload-gpx"
                  type="file"
                  className={classes.fileInput}
                  onChange={handleFile}
                />
                <IconButton edge="end" component="span" onClick={() => {}}>
                  <Tooltip title={t('sharedUpload')}>
                    <UploadFileIcon />
                  </Tooltip>
                </IconButton>
              </label>
            )}
          </Toolbar>
          {canCreate && circleStage && (
            <Typography role="status" variant="body2" sx={{ px: 2, pb: 1 }}>
              {t(circleStage === 'center' ? 'geofenceChooseCenter' : 'geofenceChooseEdge')}
            </Typography>
          )}
          <Divider />
          <GeofencesList onGeofenceSelected={setSelectedGeofenceId} />
        </Paper>
        <div className={classes.mapContainer}>
          <MapView>
            <MapGeofenceEdit
              selectedGeofenceId={selectedGeofenceId}
              circleActive={canCreate && Boolean(circleStage)}
              setCircleStage={setCircleStage}
              canCreate={canCreate}
              canEdit={access.can('geofence.edit')}
              canDelete={access.can('geofence.delete')}
            />
          </MapView>
          <MapScale />
          <MapCurrentLocation />
          <MapGeocoder />
        </div>
      </div>
    </div>
  );
};

export default GeofencesPage;
