# LogicLab — Beginner-Friendly User Guide

Welcome to **LogicLab**! This guide walks you through everything step by step, even if you have never written a program before.

---

## 1. What Is LogicLab?

LogicLab helps you learn **how to think like a programmer** before worrying about complicated programming languages like Python, Java, or C++.

It combines **two connected workspaces** inside every project:

1. **Logic Builder** — Plan your solution in plain English by breaking a problem into clear, ordered steps (plus a visual flowchart).
2. **Pseudocode IDE** — Turn those steps into readable pseudocode, **actually run it**, check it with your own test cases, and fix mistakes step by step.

### Why LogicLab Is Different From an AI Chatbot
- **Real execution, not guessing:** Your pseudocode runs on LogicLab's built-in deterministic interpreter—never via `eval()` or an AI guessing the answer. The same code and input always produce the exact same output.
- **Hints that teach, never overwrite:** When you ask AI to review your logic or code, it gives you **4 progressive hints per issue** so you can figure out the fix yourself. It never silently rewrites your work.
- **You are in charge of approval:** AI can recommend whether your logic plan looks ready, but **you** manually approve it when you are confident it covers the problem.

---

## 2. Your 5-Step Workflow

Every problem in LogicLab follows one simple rhythm:

```text
1. Create (or open) a project
        ↓
2. Break the problem into plain-English steps (Logic Builder)
        ↓
3. Run AI Logic Review, unlock hints if stuck, and manually Approve your plan
        ↓
4. Translate your steps into Pseudocode & press Run (Pseudocode IDE)
        ↓
5. Verify with Custom Test Cases & mark the project Complete
```

You can switch freely between **Logic Builder** and **Pseudocode IDE** at any time from the left sidebar or toolbar buttons.

---

## 3. Getting Started (First 2 Minutes)

### Signing In vs. Guest Workspace
When you open LogicLab, you have two ways to start:

- **Create Account / Sign In** — Enter your name, email, and a password (minimum 8 characters). Your projects, version history, test cases, and progress stay saved to your private account.
- **Try Private Guest Workspace** (or **Open Workspace** in the top bar) — Jump straight in with zero sign-up. You get an isolated workspace with both starter projects ready to explore.

> **Good to know about sessions:** For security, LogicLab keeps your sign-in token in browser memory instead of `localStorage`. If you refresh the page or close the tab, simply sign back in—registered accounts keep all saved data on the server.

### Your Two Starter Projects
Every new account and guest workspace automatically includes two ready-made projects so you can see how LogicLab works:

1. **Prime Number Verifier** *(great first read)*
   - Comes with an **approved** 5-step logic plan, working pseudocode, and 4 passing test cases.
   - Open it in **Pseudocode IDE** and click **Run** or **Run tests** to see a complete project in action.
2. **Class Score Average & Pass Count** *(great first practice)*
   - Comes with a **draft** logic plan and pseudocode containing **two intentional beginner mistakes** (missing check for `N <= 0`, and using `>` instead of `>= 60` for passing scores).
   - Try running **Review logic** or **Find mistakes** on this project to experience the 4-level progressive hint system!

---

## 4. Finding Your Way Around

The left sidebar gives you access to every area of LogicLab:

| Sidebar Item | What It Does |
|---|---|
| **Active project** dropdown | Quickly switch which project you are editing in Logic Builder or Pseudocode IDE. |
| **Dashboard** | High-level summary of your projects, recently opened work, and recent activity. |
| **My Projects** | Search, filter (`Active`, `Completed`, `Archived`), sort, create, edit, archive, or delete projects. |
| **Logic Builder** | Plan your algorithm using structured steps, free-form notes, and a live SVG flowchart. |
| **Pseudocode IDE** | Write, run, test, and review executable pseudocode side-by-side with your logic plan. |
| **Progress** | Track issues detected vs. resolved, hints unlocked by level, and recent learning activity. |
| **User Guide** | Read this guide right inside the app with live runnable beginner examples. |
| **Settings** | Change display name, Dark/Light theme, editor font size (`12px`–`18px`), autosave, and word wrap. |

---

## 5. Step-by-Step: Using the Logic Builder

Good code starts with clear thinking. Open any project and click **Logic Builder**.

### Choose How You Like to View Your Plan
Use the tabs at the top left of the Logic Builder toolbar:
- **Combined** *(default)* — Shows both your structured steps and free-form reasoning notes together.
- **Steps** — Focuses only on your ordered step cards.
- **Free Writing** — Gives you a larger space to brainstorm in plain paragraphs.
- **Flow Canvas** — Automatically draws a visual flowchart from your saved steps and dependencies. Click any node in the chart to jump right back to editing that step.

### Building Structured Steps
1. Open **Problem statement & constraints** at the top and describe what goes in, what should come out, and any tricky edge cases (for example: *"What if the input is 0 or negative?"*).
2. Click **Add step** to create a step card.
3. Click a step to expand it and fill in:
   - **Step title** — Short summary (e.g., *"Reject numbers less than or equal to 1"*).
   - **Step type** — Choose one of `Input`, `Processing`, `Decision`, `Loop`, `Output`, `Validation`, `Storage`, or `Custom`.
   - **Explanation & purpose** — Why this step exists in plain English.
   - **Condition / rule** *(optional)* — E.g., `n <= 1` or `i <= limit`.
   - **Input required / Expected outcome** — What the step needs and what it produces.
   - **Depends on steps** — Link earlier steps this step relies on (shown as connector arcs on the Flow Canvas).
4. **Reorder steps** anytime by dragging the grip handle (`⋮⋮`) or using the **Up / Down** arrow buttons. You can also **Duplicate**, **Delete**, or check off completed steps.
5. **Save safely:** Autosave runs automatically `1.2 seconds` after you stop typing (unless turned off in Settings). Click **Save snapshot** whenever you want a named backup you can restore later under **Versions**.

### Reviewing & Manually Approving Your Logic Plan
Look at the right-hand panel of Logic Builder:
1. Click **Review logic** in the top toolbar.
2. Check the **Issues** tab for any missing steps, edge cases, wrong order, or unclear conditions.
   - Click **Get logic hint** on any individual issue to unlock up to 4 progressive hints (`Question` → `Concept` → `Reasoning` → `Blueprint`).
   - Once you fix an issue in your plan, click **Mark resolved** (or re-run **Review logic** to compare changes against your previous review version).
3. Switch to the **12 Checks** tab to see how your plan scored across 12 reasoning criteria (problem understanding, inputs, outputs, correctness, order, completeness, conditions, loop termination, edge cases, contradictions, redundancy, and dependencies).
4. Switch to the **Approval** tab when you are ready:
   - Add an optional note about edge cases you verified.
   - Click **Approve logic plan** (you can also mark it for revisions or reset to draft anytime).
   - *Remember:* AI only sets the **AI recommendation**—only **you** can grant final approval.

---

## 6. Step-by-Step: Using the Pseudocode IDE

Click **Open IDE** (or **Pseudocode IDE** in the sidebar) to translate your approved plan into runnable pseudocode.

### The Three Workspace Areas
1. **Left Rail — Logic Plan Reference** *(toggle with the **Logic plan** button on wide screens)*
   - Shows your problem statement and numbered logic steps right next to your code.
   - Click **Map** on any step to link it to exact line numbers (e.g., *Lines 4–9*). Clicking a mapped step jumps straight to and highlights those lines in the editor!
2. **Center — Pseudocode Editor**
   - Highlights every real executable keyword automatically.
   - Checks syntax and basic mistakes **live as you type** (watch the gutter markers and the bottom bar: `Syntax valid` or `X syntax/semantic error(s)`).
   - Auto-indents when you press `Enter` after `IF`, `FOR`, `WHILE`, or `FUNCTION`, and un-indents `ELSE` / `END ...` lines.
3. **Right Panel — Console, Input & Tests, and Review** *(drag the vertical divider to resize on desktop)*
   - **Console** — Enter program inputs (one value per line), press **Run**, inspect output text, see final variable values, and check execution history.
   - **Input & Tests** — Save reusable custom test cases with expected output and click **Run all** to compare your actual output deterministically.
   - **Review** — Click **Find mistakes** for an AI review combining static diagnostics with logic feedback and per-issue 4-level pseudocode hints.

### How Program Inputs (`INPUT`) Work
- Put **one input value per line** in the **Program inputs** box inside the **Console** tab.
- LogicLab automatically detects the data type of each line:
  - `42` or `-3.5` → **Number**
  - `TRUE` or `FALSE` → **Boolean**
  - Anything else (like `Ada`) → **String (text)**
- **Forgot an input?** If your program hits an `INPUT` statement without enough lines provided, LogicLab pauses safely with a **Waiting for input** helper box. Type the missing value and click **Append & Run** (or press `Enter`).

### Useful Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Enter` *(Mac: `Cmd + Enter`)* | Run your pseudocode |
| `Ctrl + S` *(Mac: `Cmd + S`)* | Save a named version snapshot |
| `Ctrl + F` *(Mac: `Cmd + F`)* | Open Find & Replace inside the editor |
| `Tab` | Indent the current line or selected block (2 spaces) |
| `Shift + Tab` | Remove one level of indentation |

---

## 7. Pseudocode Cheat Sheet & Starter Examples

Keywords are **not** case-sensitive (`SET` and `set` both work), while variable and function names **are** case-sensitive (`score` and `Score` are different variables). Comments start with `//` or `#`.

### 1. Saying Hello (Input & Output)
```text
// Ask for a name and print a greeting
INPUT name
OUTPUT "Hello, " + name + "!"
```
- Sample input: `Maya`
- Output: `Hello, Maya!`
- *(Tip: `PRINT` works as an alias for `OUTPUT`.)*

### 2. Variables & Math (Celsius to Fahrenheit)
```text
INPUT celsius
SET fahrenheit = (celsius * 9 / 5) + 32
OUTPUT fahrenheit
```
- Sample input: `25`
- Output: `77`
- *(Tip: You can assign with `=`, `TO`, or `<-`, such as `SET x TO 10`.)*

### 3. Making Decisions (`IF / ELSE IF / ELSE / END IF`)
```text
INPUT score
IF score >= 60 THEN
  OUTPUT "PASS"
ELSE IF score >= 50 THEN
  OUTPUT "ALMOST"
ELSE
  OUTPUT "TRY AGAIN"
END IF
```
- Sample input: `55`
- Output: `ALMOST`
- Comparison operators: `=` (or `==`), `!=` (or `<>`), `<`, `<=`, `>`, `>=`
- Logic operators: `AND`, `OR`, `NOT`

### 4. Counting Loops (`FOR / TO / STEP / END FOR`)
```text
// Add all numbers from 1 to N
INPUT n
SET total = 0
FOR i = 1 TO n
  SET total = total + i
END FOR
OUTPUT total
```
- Sample input: `5`
- Output: `15`
- Count by 2s using `STEP`: `FOR i = 0 TO 10 STEP 2`
- Count down using a negative step: `FOR i = 5 TO 1 STEP -1`

### 5. Condition Loops (`WHILE / END WHILE`)
```text
SET count = 3
WHILE count > 0
  OUTPUT count
  SET count = count - 1
END WHILE
OUTPUT "Go!"
```
- Output: `3`, `2`, `1`, `Go!`
- Use `BREAK` to exit a loop early, or `CONTINUE` to skip straight to the next iteration.

### 6. Lists / Arrays (0-Indexed!)
Arrays start counting at **index `0`** (the first item is `scores[0]`, and the last item is `scores[LENGTH(scores) - 1]`).
```text
SET scores = [72, 88, 95, 64, 91]
SET highest = scores[0]
FOR i = 1 TO LENGTH(scores) - 1
  IF scores[i] > highest THEN
    SET highest = scores[i]
  END IF
END FOR
OUTPUT highest
```
- Output: `95`
- Create a fixed-size array filled with `0`: `ARRAY nums[5]`
- Add to the end: `PUSH(scores, 100)`
- Remove from the end: `SET last = POP(scores)`

### 7. Reusable Functions (`FUNCTION / RETURN / END FUNCTION`)
```text
FUNCTION square(n)
  RETURN n * n
END FUNCTION

INPUT value
OUTPUT square(value)
```
- Sample input: `7`
- Output: `49`
- You can also call a function as a standalone statement using `CALL myFunc(arg1, arg2)`.

### Built-In Functions

| Function | What It Returns | Example |
|---|---|---|
| `LENGTH(v)` | Number of items in an array or characters in a string | `LENGTH("hello")` → `5` |
| `ABS(n)` | Absolute (positive) value | `ABS(-9)` → `9` |
| `FLOOR(n)` | Rounds down to whole number | `FLOOR(3.9)` → `3` |
| `CEIL(n)` | Rounds up to whole number | `CEIL(3.1)` → `4` |
| `ROUND(n)` | Rounds to nearest whole number | `ROUND(3.5)` → `4` |
| `SQRT(n)` | Square root (`n >= 0`) | `SQRT(16)` → `4` |
| `MIN(a, b, ...)` | Smallest number | `MIN(4, 2, 9)` → `2` |
| `MAX(a, b, ...)` | Largest number | `MAX(4, 2, 9)` → `9` |
| `TO_NUMBER(v)` | Converts text/boolean to a number | `TO_NUMBER("42")` → `42` |
| `TO_STRING(v)` | Converts any value to text | `TO_STRING(42)` → `"42"` |
| `UPPER(s)` | Converts text to UPPERCASE | `UPPER("hi")` → `"HI"` |
| `LOWER(s)` | Converts text to lowercase | `LOWER("HI")` → `"hi"` |
| `PUSH(arr, v)` | Appends `v` to `arr`, returns new length | `PUSH(a, 5)` |
| `POP(arr)` | Removes and returns last item of `arr` | `POP(a)` |

*(Need a quick reminder while coding? Click the **Book** icon in the Pseudocode IDE toolbar anytime to open the built-in language reference popup.)*

---

## 8. How the 4-Level Progressive Hints Work

Both **Logic Builder** and **Pseudocode IDE** have their own **separate** hint history so conceptual coaching never gets mixed up with code syntax feedback.

For every issue found by AI review, hints unlock **one level at a time** (you must unlock Level 1 before Level 2, and so on):

| Level | Logic Builder Hint | Pseudocode IDE Hint |
|---|---|---|
| **Hint 1** | **Question** — A guiding question to help you spot the gap | **Direction** — Gentle conceptual direction |
| **Hint 2** | **Concept** — Explains the underlying logic idea | **Guidance** — More specific debugging guidance |
| **Hint 3** | **Reasoning** — Points directly to missing or flawed reasoning | **Concept** — Explains the underlying concept |
| **Hint 4** | **Blueprint** — Detailed conceptual walkthrough | **Strong Guide** — Guided correction (never auto-edits your code) |

> **Tip:** Try solving the issue after **Hint 1** or **Hint 2** before unlocking the next level—your **Progress** page tracks which hint levels you use so you can watch your independence grow!

---

## 9. Hands-On Mini Tutorial: Fixing Your First Project

Try this 5-minute exercise using the built-in starter project **Class Score Average & Pass Count**:

1. Select **Class Score Average & Pass Count** in the sidebar dropdown.
2. Open **Logic Builder** and read the **Problem statement & constraints** carefully:
   - Passing is `>= 60`.
   - If `N <= 0`, output `"NO SCORES"`.
3. Click **Add step** to add a **Validation** step right after Step 1: check if `n <= 0`, output `"NO SCORES"`, and stop before dividing by zero.
4. Click **Review logic** to check your updated plan, resolve any flagged issues, then open the **Approval** tab and click **Approve logic plan**.
5. Click **Open IDE** to switch to the pseudocode.
6. Click **Run tests** in the top bar—notice which test cases fail (for example, score `60` or `N = 0`).
7. Fix the condition so `60` counts as passing (`>= 60`), and add an `IF n <= 0 THEN` check before the loop and division.
8. Click **Run tests** again until **all test cases pass**.
9. Click **Complete** in the top-right corner of the IDE toolbar to review your completion checklist and mark your project **Completed**!

### Project Completion Checklist
By default, marking a project **Completed** checks three things:
- Your **Logic Plan** is manually approved by you.
- All saved **Custom Test Cases** are passing.
- There are **no open critical issues** left unresolved in your latest reviews.

---

## 10. Common Beginner Errors & Quick Fixes

| Error Type | What Usually Caused It | How to Fix It |
|---|---|---|
| **Syntax Error** (`Missing END IF` / `END FOR` / `END WHILE`) | Every opening block needs a matching closing line. | Add `END IF`, `END FOR`, `END WHILE`, or `END FUNCTION` at the end of the block. |
| **Lexical Error** (`Unterminated string`) | A piece of text is missing its closing quote. | Make sure `"Hello"` or `'Hello'` has matching quotes on the same line. |
| **Semantic Error** (`Undefined variable`) | Using a variable before setting it, or mixing up uppercase/lowercase letters (`total` vs `Total`). | Check spelling/capitalization and declare it first with `SET` or `INPUT`. |
| **Runtime Error** (`Division by zero`) | Dividing or taking `MOD` by `0`. | Add an `IF divisor = 0 THEN` check before dividing. |
| **Runtime Error** (`Index out of bounds`) | Reading `arr[5]` on a 5-item array (valid indexes are `0` to `4`). | Loop up to `LENGTH(arr) - 1`, not `LENGTH(arr)`. |
| **Missing Input** | Your code ran more `INPUT` lines than values typed in **Program inputs**. | Add one line per `INPUT` in the Console tab, or use **Append & Run**. |
| **Stopped by safety limit** | Usually an **infinite loop** where the `WHILE` condition never becomes `FALSE`. | Double-check that your loop counter updates inside the loop (e.g., `SET count = count - 1`). |

### Interpreter Safety Limits
To keep your browser and server safe from accidental infinite loops, LogicLab enforces these limits on every run:
- Max executed statements: **10,000**
- Max loop iterations: **2,500**
- Max run time: **1,500 ms**
- Max printed output: **16,000 characters**
- Max function call depth (recursion): **64**
- Max array length: **1,000 elements**
- Max queued input lines: **500**

---

## 11. Frequently Asked Questions

**Why did AI Review show an error?**
AI reviews (`Review logic`, `Find mistakes`) and progressive hints require a configured server-side Gemini API key (`GEMINI_API_KEY`). Even without AI configured, **every other feature**—Logic Builder, Flow Canvas, Pseudocode Editor, deterministic interpreter, and Custom Test Cases—works completely offline from AI.

**Did I lose my code if I made a mistake?**
Click **Undo** in the toolbar, or click the **vX** button (**Versions** in Logic Builder) to restore any earlier saved snapshot. Restoring an older snapshot automatically backs up your current draft first so nothing is overwritten permanently.

**Can I change the theme or font size?**
Yes! Use the **Sun / Moon** icon at the bottom of the sidebar to switch between Dark and Light themes, and visit **Settings** (or the font dropdown in the IDE toolbar) to adjust font size, word wrap, and autosave.

**Can I write pseudocode without finishing a logic plan first?**
Yes—both systems are usable independently. However, planning first in Logic Builder makes tricky bugs much easier to spot, and an approved logic plan is checked when marking a project complete.
