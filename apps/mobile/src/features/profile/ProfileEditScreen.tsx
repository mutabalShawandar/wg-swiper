import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Button, Card, Text, TextField, useTheme } from '@/ui';
import { PhotoManager } from './PhotoManager';
import { TagPicker } from './TagPicker';
import { WgTypePicker } from './WgTypePicker';
import type { WgType } from './constants';
import {
  useFullProfile,
  useProfileTags,
  useSeekerPrefs,
  useSetProfileTags,
  useUpdateProfileBasics,
  useUpsertSeekerPrefs,
} from './hooks';
import { fieldErrors, profileEditSchema, seekerPrefsSchema } from './schemas';

export function ProfileEditScreen() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const profile = useFullProfile();

  let content;
  if (profile.isLoading) {
    content = (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('profile.loading')} />
      </View>
    );
  } else if (profile.isError || !profile.data) {
    content = (
      <View style={[styles.center, { gap: spacing.sm }]}>
        <Text color="primary" accessibilityRole="alert">
          {t('profile.loadError')}
        </Text>
        <Button label={t('profile.retry')} onPress={() => void profile.refetch()} />
      </View>
    );
  } else {
    content = (
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}>
        <Text variant="title" accessibilityRole="header">
          {t('profile.title')}
        </Text>
        <BasicsCard
          displayName={profile.data.display_name}
          bio={profile.data.bio}
          birthdate={profile.data.birthdate}
        />
        <TagsCard />
        {profile.data.role === 'seeker' ? <SeekerPrefsCard /> : null}
        <PhotosCard />
      </ScrollView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={[styles.root, { backgroundColor: colors.background }]}>
      {content}
    </SafeAreaView>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="subtitle" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </Card>
  );
}

function BasicsCard({
  displayName,
  bio,
  birthdate,
}: {
  displayName: string | null;
  bio: string | null;
  birthdate: string | null;
}) {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const update = useUpdateProfileBasics();
  // Lazy initial state from the already-loaded profile; this card only mounts once (the parent
  // screen gates on `profile.isLoading`), so there is no later value to resync from.
  const [name, setName] = useState(displayName ?? '');
  const [bioText, setBioText] = useState(bio ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const save = () => {
    const parsed = profileEditSchema.safeParse({ displayName: name, bio: bioText });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setSaved(false);
      return;
    }
    setErrors({});
    update.mutate(parsed.data, { onSuccess: () => setSaved(true) });
  };

  return (
    <SectionCard title={t('profile.basics.title')}>
      <TextField
        label={t('profile.basics.displayName')}
        value={name}
        onChangeText={(v) => {
          setName(v);
          setSaved(false);
        }}
        maxLength={50}
        error={errors.displayName && t(errors.displayName)}
      />
      <TextField
        label={t('profile.basics.bio')}
        value={bioText}
        onChangeText={(v) => {
          setBioText(v);
          setSaved(false);
        }}
        multiline
        maxLength={500}
        error={errors.bio && t(errors.bio)}
      />
      <View style={{ gap: spacing.xs }}>
        <Text variant="label">{t('profile.basics.birthdate')}</Text>
        <Text color="textMuted">{birthdate ?? t('profile.basics.birthdateMissing')}</Text>
        <Text variant="caption" color="textMuted">
          {t('profile.basics.birthdateLocked')}
        </Text>
      </View>
      {update.isError ? (
        <Text color="primary" accessibilityRole="alert">
          {t('profile.saveError')}
        </Text>
      ) : null}
      {saved ? (
        <Text color="textMuted" accessibilityLiveRegion="polite">
          {t('profile.saved')}
        </Text>
      ) : null}
      <Button label={t('profile.save')} onPress={save} loading={update.isPending} />
    </SectionCard>
  );
}

function TagsCard() {
  const { t } = useTranslation();
  const tagsQuery = useProfileTags();

  if (tagsQuery.isLoading) {
    return (
      <SectionCard title={t('profile.tags.title')}>
        <ActivityIndicator accessibilityLabel={t('profile.loading')} />
      </SectionCard>
    );
  }
  if (tagsQuery.isError) {
    return (
      <SectionCard title={t('profile.tags.title')}>
        <Text color="primary" accessibilityRole="alert">
          {t('profile.tags.loadError')}
        </Text>
        <Button label={t('profile.retry')} onPress={() => void tagsQuery.refetch()} />
      </SectionCard>
    );
  }

  // Mounts once the catalog selection is known, so the initial state below never goes stale.
  return <TagsCardLoaded initialSlugs={tagsQuery.data ?? []} />;
}

function TagsCardLoaded({ initialSlugs }: { initialSlugs: string[] }) {
  const { t } = useTranslation();
  const setTags = useSetProfileTags();
  const [selected, setSelected] = useState<string[]>(initialSlugs);
  const [saved, setSaved] = useState(false);

  return (
    <SectionCard title={t('profile.tags.title')}>
      <TagPicker
        selected={selected}
        onChange={(slugs) => {
          setSelected(slugs);
          setSaved(false);
        }}
      />
      {setTags.isError ? (
        <Text color="primary" accessibilityRole="alert">
          {t('profile.saveError')}
        </Text>
      ) : null}
      {saved ? <Text color="textMuted">{t('profile.saved')}</Text> : null}
      <Button
        label={t('profile.save')}
        loading={setTags.isPending}
        onPress={() => setTags.mutate(selected, { onSuccess: () => setSaved(true) })}
      />
    </SectionCard>
  );
}

function SeekerPrefsCard() {
  const { t } = useTranslation();
  const prefs = useSeekerPrefs();

  if (prefs.isLoading) {
    return (
      <SectionCard title={t('profile.seekerPrefs.title')}>
        <ActivityIndicator accessibilityLabel={t('profile.loading')} />
      </SectionCard>
    );
  }
  if (prefs.isError) {
    return (
      <SectionCard title={t('profile.seekerPrefs.title')}>
        <Text color="primary" accessibilityRole="alert">
          {t('profile.loadError')}
        </Text>
        <Button label={t('profile.retry')} onPress={() => void prefs.refetch()} />
      </SectionCard>
    );
  }

  // `prefs.data` is null for a seeker who has not saved search prefs yet; mounts once with
  // either those saved values or empty defaults, so there is nothing to resync later.
  return (
    <SeekerPrefsCardLoaded
      initialCity={prefs.data?.city ?? ''}
      initialBudgetMax={prefs.data ? String(prefs.data.budget_max) : ''}
      initialWgTypes={prefs.data?.preferred_wg_types ?? []}
      initialMoveInFrom={prefs.data?.move_in_from ?? ''}
    />
  );
}

function SeekerPrefsCardLoaded({
  initialCity,
  initialBudgetMax,
  initialWgTypes,
  initialMoveInFrom,
}: {
  initialCity: string;
  initialBudgetMax: string;
  initialWgTypes: WgType[];
  initialMoveInFrom: string;
}) {
  const { t } = useTranslation();
  const upsert = useUpsertSeekerPrefs();
  const [city, setCity] = useState(initialCity);
  const [budgetMax, setBudgetMax] = useState(initialBudgetMax);
  const [wgTypes, setWgTypes] = useState<WgType[]>(initialWgTypes);
  const [moveInFrom, setMoveInFrom] = useState(initialMoveInFrom);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);

  const save = () => {
    const parsed = seekerPrefsSchema.safeParse({
      city,
      budgetMax,
      preferredWgTypes: wgTypes,
      moveInFrom,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error));
      setSaved(false);
      return;
    }
    setErrors({});
    upsert.mutate(parsed.data, { onSuccess: () => setSaved(true) });
  };

  return (
    <SectionCard title={t('profile.seekerPrefs.title')}>
      <TextField
        label={t('profile.seekerPrefs.city')}
        value={city}
        onChangeText={(v) => {
          setCity(v);
          setSaved(false);
        }}
        error={errors.city && t(errors.city)}
      />
      <TextField
        label={t('profile.seekerPrefs.budgetMax')}
        value={budgetMax}
        onChangeText={(v) => {
          setBudgetMax(v);
          setSaved(false);
        }}
        keyboardType="number-pad"
        error={errors.budgetMax && t(errors.budgetMax)}
      />
      <TextField
        label={t('profile.seekerPrefs.moveInFrom')}
        placeholder={t('profile.seekerPrefs.moveInFromPlaceholder')}
        value={moveInFrom}
        onChangeText={(v) => {
          setMoveInFrom(v);
          setSaved(false);
        }}
        maxLength={10}
        error={errors.moveInFrom && t(errors.moveInFrom)}
      />
      <View>
        <Text variant="label">{t('profile.wgType.label')}</Text>
        <WgTypePicker
          selected={wgTypes}
          onChange={(types) => {
            setWgTypes(types);
            setSaved(false);
          }}
        />
      </View>
      {upsert.isError ? (
        <Text color="primary" accessibilityRole="alert">
          {t('profile.saveError')}
        </Text>
      ) : null}
      {saved ? <Text color="textMuted">{t('profile.saved')}</Text> : null}
      <Button label={t('profile.save')} loading={upsert.isPending} onPress={save} />
    </SectionCard>
  );
}

function PhotosCard() {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('profile.photos.title')}>
      <PhotoManager />
    </SectionCard>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
});
