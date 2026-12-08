import { Autocomplete, Button, Snackbar, TextField } from '@mui/material';
import { useCallback, useRef, useState } from 'react';
import { useCatchCallback, useAsyncTask } from '../../reactHelper';
import { snackBarDurationShortMs } from '../util/duration';
import { useTranslation } from './LocalizationProvider';
import fetchOrThrow from '../util/fetchOrThrow';
import unlinkedDevices from '../util/unlinkedDevices';

const defaultTitleGetter = (item) => item.name;

const LinkField = ({
  label,
  endpointAll,
  endpointLinked,
  baseId,
  keyBase,
  keyLink,
  titleGetter = defaultTitleGetter,
  selectAll = false,
  reverse = false,
}) => {
  const t = useTranslation();
  const [active, setActive] = useState(selectAll);
  const [items, setItems] = useState();
  const [linked, setLinked] = useState();
  const [updated, setUpdated] = useState(false);
  const [saving, setSaving] = useState(false);
  const pendingRef = useRef(false);
  const createBody = useCallback(
    (linkId) =>
      reverse ? { [keyLink]: linkId, [keyBase]: baseId } : { [keyBase]: baseId, [keyLink]: linkId },
    [reverse, baseId, keyBase, keyLink],
  );

  const onSelectAll = useCatchCallback(async () => {
    if (pendingRef.current || !linked) return;
    pendingRef.current = true;
    setSaving(true);
    try {
      const response = await fetchOrThrow(endpointAll);
      const available = await response.json();
      setItems(available);
      const additions = unlinkedDevices(available, linked);
      if (additions.length) {
        await fetchOrThrow('/api/permissions/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(additions.map((item) => createBody(item.id))),
        });
      }
      setUpdated(additions.length > 0);
    } finally {
      try {
        const response = await fetchOrThrow(endpointLinked);
        setLinked(await response.json());
      } finally {
        pendingRef.current = false;
        setSaving(false);
      }
    }
  }, [endpointAll, endpointLinked, linked, createBody]);

  useAsyncTask(
    async ({ signal }) => {
      if (active) {
        const response = await fetchOrThrow(endpointAll, { signal });
        setItems(await response.json());
      }
    },
    [active, endpointAll],
  );

  useAsyncTask(
    async ({ signal }) => {
      if (active) {
        const response = await fetchOrThrow(endpointLinked, { signal });
        setLinked(await response.json());
      }
    },
    [active, endpointLinked],
  );

  const onChange = useCatchCallback(
    async (value) => {
      if (pendingRef.current || !linked) return;
      const oldValue = linked.map((it) => it.id);
      const newValue = value.map((it) => it.id);
      if (!newValue.find((it) => it < 0)) {
        const results = [];
        newValue
          .filter((it) => !oldValue.includes(it))
          .forEach((added) => {
            results.push(
              fetchOrThrow('/api/permissions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(createBody(added)),
              }),
            );
          });
        oldValue
          .filter((it) => !newValue.includes(it))
          .forEach((removed) => {
            results.push(
              fetchOrThrow('/api/permissions', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(createBody(removed)),
              }),
            );
          });
        pendingRef.current = true;
        setSaving(true);
        try {
          const outcomes = await Promise.allSettled(results);
          const failure = outcomes.find((result) => result.status === 'rejected');
          if (failure) {
            const response = await fetchOrThrow(endpointLinked);
            setLinked(await response.json());
            throw failure.reason;
          }
          setUpdated(results.length > 0);
          setLinked(value);
        } finally {
          pendingRef.current = false;
          setSaving(false);
        }
      }
    },
    [linked, createBody, endpointLinked],
  );

  return (
    <>
      <Autocomplete
        size="small"
        disabled={saving}
        loading={active && !items}
        isOptionEqualToValue={(i1, i2) => i1.id === i2.id}
        options={items || []}
        getOptionLabel={(item) => titleGetter(item)}
        slotProps={{ chip: { size: 'small' } }}
        renderInput={(params) => (
          <TextField
            {...params}
            label={label}
            placeholder={!active ? t('reportShow') : null}
            onFocus={() => setActive(true)}
            slotProps={{
              ...params.slotProps,
              inputLabel: {
                ...params.slotProps?.inputLabel,
                shrink: !active || params.slotProps?.inputLabel?.shrink,
              },
            }}
          />
        )}
        value={(items && linked) || []}
        onChange={(_, value) => onChange(value)}
        disableCloseOnSelect={selectAll}
        multiple
      />
      {selectAll && (
        <Button
          onClick={onSelectAll}
          disabled={saving || !items || !linked || !unlinkedDevices(items, linked).length}
        >
          {t('sharedSelectAll')}
        </Button>
      )}
      <Snackbar
        open={Boolean(updated)}
        onClose={() => setUpdated(false)}
        autoHideDuration={snackBarDurationShortMs}
        message={t('sharedSaved')}
      />
    </>
  );
};

export default LinkField;
