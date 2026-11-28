# Testing
You need to run tests after every code change, so that you're sure that
your code is consistent with Bastion's [style guide] and doesn't break anything.

## Step 1: Automated Tests

After you've coded your heart out, run all the specified test scripts, by
running this in your terminal:
```bash
npm run lint && npm test && npm run build
```
This will verify the consistency of the coding style with ESLint, run the unit
tests, and verify that Bastion type-checks and compiles with TypeScript.

## Step 2: Manual Tests

After you've done the automated tests, and fixed any issues found, you need to
test for yourself that your changes to the code are working fine.

> If you have any questions, feel free to ask us in the [Bastion HQ].


<!-- Links -->
[Style Guide]: https://github.com/TheBastionBot/Bastion/blob/main/eslint.config.js
[Bastion HQ]: https://discord.gg/fzx8fkt
