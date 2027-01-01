import {
  type ComponentRef,
  type JSX,
  type ReactNode,
  type Ref,
  use,
  useRef,
  useState,
} from 'react';
import {
  type LayoutChangeEvent,
  ScrollView as RNScrollView,
  type ScrollViewProps,
  type StyleProp,
  StyleSheet,
  View,
  type ViewProps,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, ScrollView as GHScrollView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useScrollOffset } from 'react-native-reanimated';
import { assignRef } from '../components/assignRef.js';
import { mapSlideHandleStyle } from '../styles/mappers/overlay.js';
import { useTheme } from '../theme/ThemeProvider.js';
import { WEB } from '../web/host.js';
import { type Slide, type SlideScrollLink, SlideScrollContext } from './useSlide.js';

export interface SlidingPanelProps extends Omit<ViewProps, 'children' | 'style'> {
  readonly ref?: Ref<ComponentRef<typeof View>> | undefined;
  readonly slide: Slide;
  readonly style?: StyleProp<ViewStyle>;
  readonly children?: ReactNode;
}

/**
 * A panel that slides and drags as `slide` says ({@link useSlide}), from
 * wherever its parent lays it out, with a handle at its top. Its
 * `SlideScrollView` hands a pull-down at its top to the drag.
 */
export function SlidingPanel({
  ref,
  slide,
  style,
  children,
  onLayout,
  ...rest
}: SlidingPanelProps): JSX.Element {
  const { theme } = useTheme();
  const { offset } = slide;
  // The dependency array lets a web build without the worklets Babel plugin (Storybook's SWC build,
  // or an app's) run this style; its only input is the shared value listed. Native warns on one.
  const motion = useAnimatedStyle(
    () => ({ transform: [{ translateY: offset.value }] }),
    WEB ? [offset] : undefined,
  );
  return (
    <GestureDetector gesture={slide.pan}>
      <Animated.View
        ref={ref}
        {...rest}
        onLayout={(event: LayoutChangeEvent) => {
          slide.onPanelLayout(event);
          onLayout?.(event);
        }}
        style={[style, motion]}
      >
        <View aria-hidden style={mapSlideHandleStyle(theme)} />
        <SlideScrollContext value={slide.scrollLink}>{children}</SlideScrollContext>
      </Animated.View>
    </GestureDetector>
  );
}

export interface SlideScrollViewProps extends ScrollViewProps {
  readonly ref?: Ref<ComponentRef<typeof RNScrollView>>;
}

const AnimatedScrollView = Animated.createAnimatedComponent(GHScrollView);

/**
 * A sliding panel's scrolling content, which hands a pull-down at its top to
 * the panel's drag (one per panel). Elsewhere, React Native's ScrollView.
 */
export function SlideScrollView(props: SlideScrollViewProps): JSX.Element {
  const link = use(SlideScrollContext);
  return link ? <SlideScroll link={link} {...props} /> : <RNScrollView {...props} />;
}

function SlideScroll({
  link,
  ref,
  contentContainerStyle,
  onLayout,
  onContentSizeChange,
  ...props
}: SlideScrollViewProps & { readonly link: SlideScrollLink }) {
  useScrollOffset(link.scrollRef, link.scrollY);
  // Whether the content has nothing to scroll, which only the web asks.
  const heights = useRef({ view: 0, content: 0 });
  const [fits, setFits] = useState(WEB);
  const measured = (height: Partial<typeof heights.current>) => {
    if (!WEB) return;
    Object.assign(heights.current, height);
    // Part of a pixel over still fits.
    setFits(heights.current.content < heights.current.view + 1);
  };
  return (
    <AnimatedScrollView
      ref={(node: ComponentRef<typeof RNScrollView> | null) => {
        link.scrollRef(node);
        assignRef(ref, node);
      }}
      simultaneousWith={link.pan}
      overScrollMode="never"
      bounces={false}
      {...props}
      contentContainerStyle={[contentContainerStyle, fits && styles.fits]}
      onLayout={(event: LayoutChangeEvent) => {
        measured({ view: event.nativeEvent.layout.height });
        onLayout?.(event);
      }}
      onContentSizeChange={(width: number, height: number) => {
        measured({ content: height });
        onContentSizeChange?.(width, height);
      }}
    />
  );
}

const styles = StyleSheet.create({
  // The browser takes a vertical drag in a scroll view even with nothing to scroll;
  // this leaves it to the panel, as `panAlong` does outside one.
  fits: { touchAction: 'pan-x' } as ViewStyle,
});
