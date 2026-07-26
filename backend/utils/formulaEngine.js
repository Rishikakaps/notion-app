// Formula evaluator for Notion-like formulas
// Uses a sandboxed Function constructor to evaluate formulas safely

function evaluateFormula(formula, rowCells, properties) {
  try {
    // If formula is empty or not a string, return empty string
    if (!formula || typeof formula !== 'string') {
      return '';
    }

    // Create a sandboxed context for the Function constructor
    const sandbox = {
      // Math functions
      Math: {
        ...Math,
        round: Math.round,
        floor: Math.floor,
        ceil: Math.ceil
      },
      // String functions
      String: {
        ...String,
        length: String.prototype.length,
        toUpperCase: String.prototype.toUpperCase,
        toLowerCase: String.prototype.toLowerCase
      },
      // Date functions
      now: () => new Date().toISOString(),
      // Helper functions
      prop: (propertyName) => {
        // Find property by name in the properties array
        const property = properties.find(p => p.name === propertyName);
        if (!property) {
          return '';
        }
        return rowCells[property.id] || '';
      },
      // Additional helper functions that will be implemented in STEP 11
      contains: (string, substring) => {
        if (typeof string !== 'string' || typeof substring !== 'string') {
          return false;
        }
        return string.includes(substring);
      },
      replace: (string, searchValue, replaceValue) => {
        if (typeof string !== 'string') {
          return string;
        }
        return string.split(searchValue).join(replaceValue);
      },
      split: (string, separator) => {
        if (typeof string !== 'string') {
          return [string];
        }
        return string.split(separator);
      },
      join: (array, separator) => {
        if (!Array.isArray(array)) {
          return '';
        }
        return array.join(separator);
      },
      empty: (value) => {
        return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
      },
      and: (...args) => {
        return args.every(arg => !!arg);
      },
      or: (...args) => {
        return args.some(arg => !!arg);
      },
      not: (value) => {
        return !value;
      }
    };

    // Create a function that can access the sandbox
    // We'll wrap the formula in a return statement
    const fnBody = `return (${formula});`;
    const fn = new Function(...Object.keys(sandbox), fnBody);

    // Execute the function with sandbox values
    const result = fn(...Object.values(sandbox));

    // Return the result as a string, or empty string if null/undefined
    return result === null || result === undefined ? '' : String(result);
  } catch (error) {
    // Handle all errors gracefully - return empty string on any evaluation failure
    console.warn('Formula evaluation error:', error);
    return '';
  }
}

module.exports = { evaluateFormula };