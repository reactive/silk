import {
  Button,
  Dialog,
  Inline,
  Listbox,
  Popover,
  Stack,
  Text,
} from '@reactive/silk-native';
import { type ComponentRef, type JSX, useRef, useState } from 'react';
import type { View } from 'react-native';

interface Choice {
  readonly value: string;
  readonly label: string;
  readonly hint: string;
  readonly disabled?: boolean;
}

const PLANS: readonly Choice[] = [
  { value: 'free', label: 'Free', hint: 'One project' },
  { value: 'pro', label: 'Pro', hint: 'Unlimited projects' },
  { value: 'team', label: 'Team', hint: 'Shared workspaces' },
  { value: 'enterprise', label: 'Enterprise', hint: 'SSO and audit log', disabled: true },
];

const VISIBILITY: readonly Choice[] = [
  { value: 'private', label: 'Private', hint: 'Only you' },
  { value: 'team', label: 'Team', hint: 'Everyone in the workspace' },
  { value: 'public', label: 'Public', hint: 'Anyone with the link' },
];

/** Dialog (centered and as a bottom sheet) and Popovers holding a Listbox, one inside the Dialog. */
export function Overlays(): JSX.Element {
  const [dialogOpen, setDialogOpen] = useState(false);
  // Kept while closing, so a sheet fades out as a sheet.
  const [placement, setPlacement] = useState<'center' | 'bottom'>('center');
  const openDialog = (at: 'center' | 'bottom') => {
    setPlacement(at);
    setDialogOpen(true);
  };
  const [plan, setPlan] = useState('pro');
  const [visibility, setVisibility] = useState('private');
  return (
    <Stack gap="2">
      <Text role="heading">Overlays</Text>
      <Inline gap="2" wrap="wrap">
        <Button size="sm" onPress={() => openDialog('center')} testID="open-dialog">
          Dialog
        </Button>
        <Button size="sm" variant="outline" onPress={() => openDialog('bottom')} testID="open-sheet">
          Sheet
        </Button>
        <Picker
          name="Plan"
          choices={PLANS}
          value={plan}
          onValueChange={setPlan}
          testID="popover"
        />
      </Inline>
      <Dialog.Root open={dialogOpen} onOpenChange={setDialogOpen}>
        <Dialog.Content placement={placement} testID="dialog">
          <Stack gap="5">
            <Stack gap="2">
              <Dialog.Title>Rename project</Dialog.Title>
              <Text tone="secondary" measure="prose">
                The new name shows everywhere the project appears, including shared links.
              </Text>
            </Stack>
            <Picker
              name="Visibility"
              choices={VISIBILITY}
              value={visibility}
              onValueChange={setVisibility}
              testID="dialog-popover"
            />
            <Inline gap="2" justify="end">
              <Button variant="ghost" tone="neutral" onPress={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button onPress={() => setDialogOpen(false)}>Rename</Button>
            </Inline>
          </Stack>
        </Dialog.Content>
      </Dialog.Root>
    </Stack>
  );
}

/** A button naming the choice, which opens a Popover listing the choices under it. */
function Picker({
  name,
  choices,
  value,
  onValueChange,
  testID,
}: {
  readonly name: string;
  readonly choices: readonly Choice[];
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  readonly testID: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const chosen = choices.find((c) => c.value === value);
  return (
    <>
      <Button
        ref={anchor}
        size="sm"
        variant="outline"
        tone="neutral"
        onPress={() => setOpen((was) => !was)}
        testID={`open-${testID}`}
      >
        {name}: {chosen?.label}
      </Button>
      <Popover.Root open={open} onOpenChange={setOpen} anchor={anchor}>
        <Popover.Content size="sm" side="bottom" align="start" testID={testID}>
          <Listbox.Root accessibilityLabel={name} value={value} onValueChange={onValueChange}>
            {choices.map((c) => (
              <Listbox.Item
                key={c.value}
                value={c.value}
                disabled={c.disabled ?? false}
                accessibilityLabel={`${c.label}, ${c.hint}`}
              >
                <Stack gap="0">
                  <Listbox.ItemText>{c.label}</Listbox.ItemText>
                  <Listbox.ItemText role="caption" tone="secondary">
                    {c.hint}
                  </Listbox.ItemText>
                </Stack>
              </Listbox.Item>
            ))}
          </Listbox.Root>
        </Popover.Content>
      </Popover.Root>
    </>
  );
}
