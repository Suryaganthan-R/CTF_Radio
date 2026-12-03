import React from 'react';
import { Controller, type Control, type FieldValues, type Path } from 'react-hook-form';
import type { TextInputProps } from 'react-native';
import { Field, type IconName } from './ui';

export function FormField<T extends FieldValues>({ control, name, label, icon, secure, ...p }: { control: Control<T>; name: Path<T>; label: string; icon?: IconName; secure?: boolean } & Omit<TextInputProps, 'value' | 'onChangeText' | 'onBlur'>) {
  return (
    <Controller control={control} name={name} render={({ field, fieldState }) => (
      <Field {...p} label={label} icon={icon} secure={secure} value={(field.value as string | undefined) ?? ''} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
    )} />
  );
}
