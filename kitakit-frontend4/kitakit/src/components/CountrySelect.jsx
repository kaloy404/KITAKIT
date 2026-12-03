import { useId } from "react";
import { Globe, ChevronDown } from "lucide-react";

import countries from "../data/countries.json";
import "./CountrySelect.css";

export default function CountrySelect({
  value,
  onChange,
  disabled = false,
}) {
  const id = useId();

  return (
    <div className="kit-auth-field">

      <label htmlFor={id}>
        Country / territory
      </label>

      <div className="kit-auth-input kit-auth-country">

        <Globe
          size={18}
          className="kit-auth-country-globe"
          aria-hidden="true"
        />

        <select
          id={id}
          name="country"
          {...(
            value !== undefined
              ? { value }
              : { defaultValue: "" }
          )}
          onChange={onChange}
          disabled={disabled}
          autoComplete="country"
          aria-describedby={`${id}-hint`}
          required
        >
          <option value="" disabled>
            Select your country / territory
          </option>

          {countries.map((country) => (
            <option
              key={country.code}
              value={country.name}
            >
              {country.name}
            </option>
          ))}
        </select>

        <ChevronDown
          size={16}
          className="kit-auth-country-chevron"
          aria-hidden="true"
        />

      </div>

      <small id={`${id}-hint`}>
        Where you are based. Admins see country-level
        totals, not your exact or live location.
      </small>

    </div>
  );
}