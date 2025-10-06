
import React from 'react';

const Spinner: React.FC<{ text?: string }> = ({ text = "Generating..." }) => {
  return (
    <div className="flex flex-col items-center justify-center gap-4 p-4 text-center">
      <div className="w-12 h-12 border-4 border-dark-border border-t-brand-cyan rounded-full animate-spin"></div>
      <p className="text-brand-cyan font-display animate-pulse">{text}</p>
    </div>
  );
};

export default Spinner;
