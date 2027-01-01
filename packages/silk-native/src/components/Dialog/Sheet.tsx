import type { JSX } from 'react';
import { StyleSheet, type ViewStyle } from 'react-native';
import Animated, { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import {
  type DialogContentProps,
  DialogShell,
  dialogShellStyles,
  BaseDialog,
  useDialogContext,
  useDialogStyle,
  useDialogVariants,
} from './BaseDialog.js';
import { SlidingPanel } from '../../overlay/SlidingPanel.js';
import { SlideScrollContext, useSlide } from '../../overlay/useSlide.js';
import { WEB } from '../../web/host.js';

/**
 * `Dialog.Content`: a bottom sheet drags (below); any other placement is the
 * base dialog's.
 */
export function SheetContent(props: DialogContentProps): JSX.Element {
  const { placement } = useDialogVariants(props);
  if (placement === 'bottom') return <DraggableSheet {...props} />;
  // A centered dialog opened from a sheet scrolls on its own, not as the sheet's content.
  return (
    <SlideScrollContext value={null}>
      <BaseDialog.Content {...props} />
    </SlideScrollContext>
  );
}

/** The bottom sheet: the base dialog's shell, its veil fading as the panel in it slides ({@link useSlide}). */
function DraggableSheet({
  size,
  // Taken out of `rest` so the panel's view never gets it; SheetContent already chose bottom.
  placement: _placement,
  style,
  overlayStyle,
  ...rest
}: DialogContentProps): JSX.Element {
  const { open, onOpenChange } = useDialogContext('Content');
  const { veil, panel } = useDialogStyle({ size, placement: 'bottom' });
  const slide = useSlide({ open, onClose: () => onOpenChange(false), travel: 'height' });
  const { offset, height } = slide;
  // A dependency array for the same reason as `SlidingPanel`'s.
  const veilMotion = useAnimatedStyle(
    () => ({ opacity: interpolate(offset.value, [0, height.value], [1, 0], 'clamp') }),
    WEB ? [offset, height] : undefined,
  );

  return (
    <DialogShell
      visible={slide.presented}
      animationType="none"
      onClose={slide.requestClose}
      veil={[veil, overlayStyle, styles.clearVeil]}
      // Its Catcher is an Animated.View, which takes the animated style the shell's type doesn't name.
      catcher={[veil, overlayStyle, veilMotion as unknown as ViewStyle]}
      Catcher={Animated.View}
    >
      <SlidingPanel {...rest} slide={slide} style={[panel, dialogShellStyles.overVeil, style]} />
    </DialogShell>
  );
}

const styles = StyleSheet.create({
  // The veil lays out the panel, with the caller's overlayStyle; its color
  // fades with the sheet's offset, on the press catcher.
  clearVeil: { backgroundColor: 'transparent' },
});
