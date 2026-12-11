import type {
  AvatarVariantProps,
  BadgeVariantProps,
  BoxVariantProps,
  ButtonVariantProps,
  CardVariantProps,
  CheckboxVariantProps,
  DialogVariantProps,
  HeadingVariantProps,
  InlineVariantProps,
  InputVariantProps,
  PopoverVariantProps,
  ProgressVariantProps,
  RadioGroupVariantProps,
  SelectVariantProps,
  SeparatorVariantProps,
  SkeletonVariantProps,
  SliderVariantProps,
  SpinnerVariantProps,
  StackVariantProps,
  StatusDotVariantProps,
  SurfaceVariantProps,
  SwitchVariantProps,
  TextVariantProps,
  TextareaVariantProps,
} from '@reactive/silk-core';
import { type Context, createContext } from 'react';

/**
 * Typed per-component defaults for recipe-bearing native components.
 * Nested SilkProviders replace the entire map (no component-level merge).
 * Field has no recipe — excluded (matches web).
 */
export interface SilkDefaults {
  readonly Box?: Partial<BoxVariantProps>;
  readonly Stack?: Partial<StackVariantProps>;
  readonly Inline?: Partial<InlineVariantProps>;
  readonly Text?: Partial<TextVariantProps>;
  readonly Button?: Partial<ButtonVariantProps>;
  readonly Surface?: Partial<SurfaceVariantProps>;
  readonly Card?: Partial<CardVariantProps>;
  readonly Heading?: Partial<HeadingVariantProps>;
  readonly Badge?: Partial<BadgeVariantProps>;
  readonly Separator?: Partial<SeparatorVariantProps>;
  readonly Avatar?: Partial<AvatarVariantProps>;
  readonly StatusDot?: Partial<StatusDotVariantProps>;
  readonly Skeleton?: Partial<SkeletonVariantProps>;
  readonly Spinner?: Partial<SpinnerVariantProps>;
  readonly Progress?: Partial<ProgressVariantProps>;
  readonly Input?: Partial<InputVariantProps>;
  readonly Textarea?: Partial<TextareaVariantProps>;
  readonly Checkbox?: Partial<CheckboxVariantProps>;
  readonly Switch?: Partial<SwitchVariantProps>;
  readonly Slider?: Partial<SliderVariantProps>;
  readonly RadioGroup?: Partial<RadioGroupVariantProps>;
  readonly Dialog?: Partial<DialogVariantProps>;
  readonly Popover?: Partial<PopoverVariantProps>;
  /** Listbox items, in web `Select`'s vocabulary (`size`, `density`). */
  readonly Listbox?: Partial<SelectVariantProps>;
}

/** @internal No defaults: what a tree outside any `SilkProvider` reads. */
export const EMPTY_DEFAULTS: SilkDefaults = {};

/** @internal What `useSilkDefaults` reads; a floating layer hosted elsewhere provides it again. */
export const SilkDefaultsContext: Context<SilkDefaults> =
  createContext<SilkDefaults>(EMPTY_DEFAULTS);
