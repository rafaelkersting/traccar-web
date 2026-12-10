import '@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css';
import * as maplibregl from 'maplibre-gl';
import MapboxDraw from '@mapbox/mapbox-gl-draw';
import { useCallback, useEffect, useMemo } from 'react';

import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '@mui/material/styles';
import { map } from '../core/MapView';
import {
  editCircleArea,
  findFonts,
  fromMapCoordinates,
  geofenceToFeature,
  geometryToArea,
} from '../core/mapUtil';
import { errorsActions, geofencesActions } from '../../store';
import { useCatchCallback } from '../../reactHelper';
import drawTheme from './theme';
import { useTranslation } from '../../common/components/LocalizationProvider';
import fetchOrThrow from '../../common/util/fetchOrThrow';

MapboxDraw.constants.classes.CONTROL_BASE = 'maplibregl-ctrl';
MapboxDraw.constants.classes.CONTROL_PREFIX = 'maplibregl-ctrl-';
MapboxDraw.constants.classes.CONTROL_GROUP = 'maplibregl-ctrl-group';

const selectionWithoutGeometryEditing = {
  ...MapboxDraw.modes.simple_select,
  startOnActiveFeature() {},
  clickOnVertex() {},
  clickOnFeature(state, event) {
    const selected = this.isSelected(event.featureTarget.properties.id);
    if (!selected || event.originalEvent.shiftKey) {
      MapboxDraw.modes.simple_select.clickOnFeature.call(this, state, event);
    }
  },
  toDisplayFeatures(state, geojson, display) {
    MapboxDraw.modes.simple_select.toDisplayFeatures.call(this, state, geojson, (feature) => {
      if (feature === geojson) display(feature);
    });
  },
};

const circleDrawingMode = {
  onSetup({ onPoint }) {
    return { onPoint };
  },
  onClick({ onPoint }, { lngLat }) {
    onPoint(lngLat);
  },
  onTap({ onPoint }, { lngLat }) {
    onPoint(lngLat);
  },
  toDisplayFeatures(_state, feature, display) {
    display(feature);
  },
};

const MapGeofenceEdit = ({
  selectedGeofenceId,
  circleActive,
  setCircleStage,
  canCreate,
  canEdit,
  canDelete,
}) => {
  const theme = useTheme();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const t = useTranslation();

  const draw = useMemo(
    () =>
      new MapboxDraw({
        displayControlsDefault: false,
        controls: {
          polygon: canCreate,
          line_string: canCreate,
          trash: canDelete,
        },
        modes: {
          ...MapboxDraw.modes,
          simple_select: canEdit ? MapboxDraw.modes.simple_select : selectionWithoutGeometryEditing,
          draw_circle: circleDrawingMode,
        },
        userProperties: true,
        styles: [
          ...drawTheme,
          {
            id: 'gl-draw-title',
            type: 'symbol',
            filter: ['all'],
            layout: {
              'text-field': '{user_name}',
              'text-font': findFonts(map),
              'text-size': 12,
            },
            paint: {
              'text-halo-color': 'white',
              'text-halo-width': 1,
            },
          },
        ],
      }),
    [canCreate, canEdit, canDelete],
  );

  const geofences = useSelector((state) => state.geofences.items);

  const refreshGeofences = useCatchCallback(async () => {
    const response = await fetchOrThrow('/api/geofences');
    dispatch(geofencesActions.refresh(await response.json()));
  }, [dispatch]);

  useEffect(() => {
    refreshGeofences();

    map.addControl(draw, theme.direction === 'rtl' ? 'top-right' : 'top-left');
    return () => map.removeControl(draw);
  }, [refreshGeofences, draw, theme.direction]);

  const createGeofence = useCallback(
    async (area) => {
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
    },
    [dispatch, navigate, t],
  );

  useEffect(() => {
    if (!canCreate) return undefined;

    const listener = (event) => {
      const feature = event.features[0];
      draw.delete(feature.id);
      createGeofence(geometryToArea(feature.geometry));
    };

    map.on('draw.create', listener);
    return () => map.off('draw.create', listener);
  }, [canCreate, createGeofence, draw]);

  useEffect(() => {
    if (!circleActive) return undefined;

    const canvas = map.getCanvas();
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';
    let center;
    let submitted = false;
    const onPoint = (lngLat) => {
      if (submitted) return;
      const point = new maplibregl.LngLat(...fromMapCoordinates(lngLat.lng, lngLat.lat)).wrap();
      if (!center) {
        center = point;
        setCircleStage('radius');
        return;
      }
      const radius = Math.round(center.distanceTo(point));
      if (radius < 1) return;

      submitted = true;
      setCircleStage(null);
      createGeofence(`CIRCLE (${center.lat} ${center.lng}, ${radius})`);
    };
    draw.changeMode('draw_circle', { onPoint });
    return () => {
      if (draw.getMode() === 'draw_circle') draw.changeMode('simple_select', { featureIds: [] });
      canvas.style.cursor = previousCursor;
    };
  }, [circleActive, createGeofence, draw, setCircleStage]);

  useEffect(() => {
    if (!canDelete) return undefined;

    const listener = async (event) => {
      const feature = event.features[0];
      try {
        await fetchOrThrow(`/api/geofences/${feature.id}`, { method: 'DELETE' });
        refreshGeofences();
      } catch (error) {
        dispatch(errorsActions.push(error.message));
      }
    };

    map.on('draw.delete', listener);
    return () => map.off('draw.delete', listener);
  }, [canDelete, dispatch, refreshGeofences]);

  useEffect(() => {
    if (!canEdit) return undefined;

    const listener = async (event) => {
      const feature = event.features[0];
      const item = Object.values(geofences).find((i) => i.id === feature.id);
      if (item) {
        const area = item.area.startsWith('CIRCLE')
          ? editCircleArea(
              item.area,
              geofenceToFeature(theme, item).geometry,
              feature.geometry,
              event.action,
            )
          : geometryToArea(feature.geometry);
        if (area === item.area) {
          refreshGeofences();
          return;
        }
        const updatedItem = { ...item, area };
        try {
          await fetchOrThrow(`/api/geofences/${feature.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updatedItem),
          });
          refreshGeofences();
        } catch (error) {
          dispatch(errorsActions.push(error.message));
        }
      }
    };

    map.on('draw.update', listener);
    return () => map.off('draw.update', listener);
  }, [canEdit, dispatch, geofences, refreshGeofences, theme]);

  useEffect(() => {
    draw.deleteAll();
    Object.values(geofences).forEach((geofence) => {
      draw.add(geofenceToFeature(theme, geofence));
    });
  }, [geofences, draw, theme]);

  useEffect(() => {
    const feature = selectedGeofenceId && draw.get(selectedGeofenceId);
    if (feature) {
      let { coordinates } = feature.geometry;
      if (Array.isArray(coordinates[0][0])) {
        [coordinates] = coordinates;
      }
      const bounds = coordinates.reduce(
        (bounds, coordinate) => bounds.extend(coordinate),
        new maplibregl.LngLatBounds(coordinates[0], coordinates[1]),
      );
      const canvas = map.getCanvas();
      map.fitBounds(bounds, { padding: Math.min(canvas.width, canvas.height) * 0.1 });
    }
  }, [selectedGeofenceId, draw]);

  return null;
};

export default MapGeofenceEdit;
