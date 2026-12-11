import React from 'react';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  helper?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  htmlFor,
  required,
  helper,
  error,
  children,
  className = '',
}) => {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label
        htmlFor={htmlFor}
        className="text-[14px] font-semibold text-[#102A43] flex items-center gap-1"
      >
        <span>{label}</span>
        {required && (
          <span className="text-[#C2413B]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-[13px] font-medium text-[#C2413B]">
          {error}
        </p>
      ) : helper ? (
        <p className="text-[13px] text-[#627D98]">{helper}</p>
      ) : null}
    </div>
  );
};
