import { Field } from "formik";
import * as _ from "lodash";
import * as React from "react";

export const Dropdown = (props: {
  fieldName: string;
  options: {};
  optionLabels?: Record<string, string>;
  children: any;
}) => (
  <div className="c-dropdown">
    <span>{props.children}</span>
    <SelectOptions {...props} />
  </div>
);

function SelectOptions(props: {
  fieldName: string;
  options: {};
  optionLabels?: Record<string, string>;
}) {
  return (
    <Field component="select" name={props.fieldName}>
      {_.values<string>(props.options).map(option => (
        <option value={option} key={option}>
          {props.optionLabels?.[option] || option}
        </option>
      ))}
    </Field>
  );
}
