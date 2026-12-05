import { useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Photo, Text, useTheme } from '@/ui';
import { MAX_PHOTOS } from './constants';
import {
  useDeleteProfilePhoto,
  useProfilePhotos,
  useReorderProfilePhotos,
  useUploadProfilePhoto,
} from './hooks';
import { TooManyPhotosError } from './api';

/**
 * Pick/take, upload, reorder (buttons, not drag-only) and delete profile photos.
 * Storage contract: see `constants.ts` (`PROFILE_PHOTO_BUCKET`).
 */
export function PhotoManager() {
  const { t } = useTranslation();
  const { colors, spacing } = useTheme();
  const { photos, urlByPath, isLoading, isError, refetch } = useProfilePhotos();
  const upload = useUploadProfilePhoto();
  const remove = useDeleteProfilePhoto();
  const reorder = useReorderProfilePhotos();
  const [pickError, setPickError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const atLimit = photos.length >= MAX_PHOTOS;

  const handlePicked = async (result: ImagePicker.ImagePickerResult) => {
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    setActionError(null);
    try {
      await upload.mutateAsync({
        existing: photos,
        fileUri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
      });
    } catch (error) {
      setActionError(
        error instanceof TooManyPhotosError
          ? 'profile.photos.limitReached'
          : 'profile.photos.uploadError',
      );
    }
  };

  const pickFromLibrary = async () => {
    setPickError(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPickError('profile.photos.permissionDenied');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    await handlePicked(result);
  };

  const takePhoto = async () => {
    setPickError(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setPickError('profile.photos.permissionDenied');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
    await handlePicked(result);
  };

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= photos.length) return;
    const ids = photos.map((p) => p.id);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    setActionError(null);
    try {
      await reorder.mutateAsync(ids);
    } catch {
      setActionError('profile.photos.reorderError');
    }
  };

  const handleDelete = async (id: string) => {
    const photo = photos.find((p) => p.id === id);
    if (!photo) return;
    setActionError(null);
    try {
      await remove.mutateAsync(photo);
    } catch {
      setActionError('profile.photos.deleteError');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={t('profile.loading')} />
      </View>
    );
  }

  if (isError) {
    return (
      <View style={[styles.center, { gap: spacing.sm }]}>
        <Text color="primary" accessibilityRole="alert">
          {t('profile.photos.loadError')}
        </Text>
        <Button label={t('profile.retry')} onPress={() => void refetch()} />
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      {photos.length === 0 ? (
        <Text color="textMuted">{t('profile.photos.empty')}</Text>
      ) : (
        <View style={[styles.grid, { gap: spacing.sm }]}>
          {photos.map((photo, index) => (
            <View key={photo.id} style={[styles.tile, { gap: spacing.xs }]}>
              <Photo
                uri={urlByPath[photo.path]}
                accessibilityLabel={t('profile.photos.photoLabel', { position: index + 1 })}
                size={96}
                style={styles.photoFrame}
                testID={`profile-photo-${index}`}
              />
              {index === 0 ? (
                <Text variant="caption" color="textMuted">
                  {t('profile.photos.mainPhoto')}
                </Text>
              ) : null}
              <View style={[styles.row, { gap: spacing.xs }]}>
                <Button
                  variant="icon"
                  icon="arrow-back"
                  size={36}
                  disabled={index === 0 || reorder.isPending}
                  accessibilityLabel={t('profile.photos.moveEarlier', { position: index + 1 })}
                  onPress={() => void move(index, -1)}
                />
                <Button
                  variant="icon"
                  icon="arrow-forward"
                  size={36}
                  disabled={index === photos.length - 1 || reorder.isPending}
                  accessibilityLabel={t('profile.photos.moveLater', { position: index + 1 })}
                  onPress={() => void move(index, 1)}
                />
                <Button
                  variant="icon"
                  icon="trash"
                  size={36}
                  tone={{ background: 'surface', foreground: 'primary' }}
                  loading={remove.isPending}
                  accessibilityLabel={t('profile.photos.delete', { position: index + 1 })}
                  onPress={() => void handleDelete(photo.id)}
                />
              </View>
            </View>
          ))}
        </View>
      )}

      {pickError ? (
        <Text color="primary" accessibilityRole="alert">
          {t(pickError)}
        </Text>
      ) : null}
      {actionError ? (
        <Text color="primary" accessibilityRole="alert">
          {t(actionError)}
        </Text>
      ) : null}
      {atLimit ? (
        <Text variant="caption" color="textMuted">
          {t('profile.photos.limitReached')}
        </Text>
      ) : (
        <View style={[styles.row, { gap: spacing.sm }]}>
          <Button
            variant="secondary"
            icon="images"
            label={t('profile.photos.addFromLibrary')}
            loading={upload.isPending}
            onPress={() => void pickFromLibrary()}
          />
          <Button
            variant="secondary"
            icon="camera"
            label={t('profile.photos.takePhoto')}
            loading={upload.isPending}
            onPress={() => void takePhoto()}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  tile: { width: 108, alignItems: 'center' },
  photoFrame: { borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
