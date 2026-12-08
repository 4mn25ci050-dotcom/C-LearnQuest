import type {
  ActivityType,
  CodeExample,
  CodeTestCase,
  TopicTestQuestion,
} from "@clearnquest/shared-contracts";

export interface SeedActivity {
  id: string;
  orderIndex: number;
  type: ActivityType;
  title: string;
  prompt: string;
  xpReward: number;
  coinReward: number;
  payloadJson: Record<string, unknown>;
}

export interface SeedTopicTest {
  id: string;
  title: string;
  passPercent: number;
  questions: TopicTestQuestion[];
}

export interface SeedLesson {
  id: string;
  orderIndex: number;
  title: string;
  summary: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED";
  estimatedMinutes: number;
  notesMarkdown: string;
  examples: CodeExample[];
  keyTakeaways: string[];
  xpReward: number;
  coinReward: number;
  syncSeq: number;
  topicTest: SeedTopicTest;
  activities: SeedActivity[];
}

export interface SeedLevel {
  id: string;
  orderIndex: number;
  title: string;
  description: string;
  icon: string;
  lessons: SeedLesson[];
}

export interface SeedGradeTrack {
  id: string;
  standardGrade: 5 | 6 | 7 | 8 | 9 | 10;
  title: string;
  tierName: string;
  accentColor: string;
  levels: SeedLevel[];
}

export interface SeedBadge {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  xpBonus: number;
  coinBonus: number;
}

export interface SeedDailyChallenge {
  id: string;
  dateKey: string;
  title: string;
  prompt: string;
  standardGrade: 5 | 6 | 7 | 8 | 9 | 10;
  type: "QUIZ" | "C_CODING";
  options?: string[];
  correctIndex?: number;
  starterCode?: string;
  expectedOutput?: string;
  xpReward: number;
  coinReward: number;
}

export const BADGES_SEED: SeedBadge[] = [
  {
    id: "badge-first-hello",
    code: "FIRST_HELLO",
    title: "Hello, C World!",
    description: "Complete your first C coding activity or lesson.",
    icon: "👋",
    xpBonus: 50,
    coinBonus: 25,
  },
  {
    id: "badge-quiz-whiz",
    code: "QUIZ_WHIZ",
    title: "Quiz Whiz",
    description: "Score 100% on any Topic Test.",
    icon: "🏆",
    xpBonus: 75,
    coinBonus: 35,
  },
  {
    id: "badge-bug-squasher",
    code: "BUG_SQUASHER",
    title: "Bug Squasher",
    description: "Fix and pass a Debug Quest challenge.",
    icon: "🐞",
    xpBonus: 60,
    coinBonus: 30,
  },
  {
    id: "badge-puzzle-pro",
    code: "PUZZLE_PRO",
    title: "Logic Builder",
    description: "Complete a Code Arrangement or Puzzle activity.",
    icon: "🧩",
    xpBonus: 50,
    coinBonus: 25,
  },
  {
    id: "badge-code-runner",
    code: "CODE_RUNNER",
    title: "C Compiler Kid",
    description: "Solve 3 C coding exercises cleanly.",
    icon: "💻",
    xpBonus: 100,
    coinBonus: 50,
  },
  {
    id: "badge-daily-hero",
    code: "DAILY_HERO",
    title: "Daily Mission Hero",
    description: "Complete a Daily Challenge mission.",
    icon: "⚡",
    xpBonus: 60,
    coinBonus: 30,
  },
  {
    id: "badge-streak-3",
    code: "STREAK_3",
    title: "3-Day Flame",
    description: "Maintain a 3-day learning streak.",
    icon: "🔥",
    xpBonus: 80,
    coinBonus: 40,
  },
  {
    id: "badge-offline-sync",
    code: "OFFLINE_EXPLORER",
    title: "Home Sync Explorer",
    description: "Practice on the Android app and sync progress to school.",
    icon: "📱",
    xpBonus: 75,
    coinBonus: 40,
  },
  {
    id: "badge-xp-250",
    code: "XP_250",
    title: "Rising Coder",
    description: "Reach 250 total XP across lessons and practice.",
    icon: "🌟",
    xpBonus: 50,
    coinBonus: 30,
  },
  {
    id: "badge-xp-1000",
    code: "XP_1000",
    title: "Grand C Master",
    description: "Reach 1,000 total XP across C-Learn Quest.",
    icon: "👑",
    xpBonus: 150,
    coinBonus: 100,
  },
];

export const DAILY_CHALLENGES_SEED: SeedDailyChallenge[] = [
  {
    id: "daily-default",
    dateKey: "2026-12-01",
    title: "Today's C Quest: Even or Odd Check",
    prompt:
      "Write a C program that prints 'Even' if number = 14 is divisible by 2, otherwise prints 'Odd'.",
    standardGrade: 6,
    type: "C_CODING",
    starterCode:
      "#include <stdio.h>\n\nint main() {\n    int number = 14;\n    // Print Even or Odd\n    return 0;\n}\n",
    expectedOutput: "Even",
    xpReward: 60,
    coinReward: 30,
  },
];

function cCodingPayload(
  starterCode: string,
  solutionHint: string,
  testCases: CodeTestCase[]
): Record<string, unknown> {
  return {
    starterCode,
    solutionHint,
    testCases,
  };
}

export const CURRICULUM_SEED: SeedGradeTrack[] = [
  // =========================================================================
  // CLASS 5: SEEDLING CODERS (Intro to Programming, What is C, C Structure)
  // =========================================================================
  {
    id: "track-std5",
    standardGrade: 5,
    title: "Class 5 — Seedling Coders",
    tierName: "Seedling",
    accentColor: "#10b981",
    levels: [
      {
        id: "lvl-std5-1",
        orderIndex: 1,
        title: "Welcome to Coding & C",
        description: "Learn what programming is, meet the C language, and write your very first C program!",
        icon: "🌱",
        lessons: [
          {
            id: "std5-l1",
            orderIndex: 1,
            title: "Introduction to Programming",
            summary: "Understand step-by-step instructions (algorithms) and how computers follow your commands.",
            difficulty: "BEGINNER",
            estimatedMinutes: 12,
            xpReward: 50,
            coinReward: 20,
            syncSeq: 1,
            notesMarkdown: `### What is Programming?
Imagine giving a robot friend instructions to make a sandwich:
1. Take two slices of bread.
2. Spread peanut butter on one slice.
3. Put the slices together.

Computers work the exact same way! A **program** is a clear, step-by-step list of instructions written in a language a computer understands.

### Why Order Matters
If you put the slices together *before* spreading the butter, it won't work! In programming, this ordered sequence of steps is called an **algorithm**.

### What Computers Are Great At
- Following exact instructions fast (millions of steps per second!)
- Repeating boring tasks without getting tired
- Remembering numbers and text accurately`,
            examples: [
              {
                id: "std5-l1-ex1",
                title: "Step-by-Step Morning Routine in C",
                description: "Notice how C runs each printf line from top to bottom in exact order.",
                code: `#include <stdio.h>\n\nint main() {\n    printf("Step 1: Wake up!\\n");\n    printf("Step 2: Pack school bag\\n");\n    printf("Step 3: Learn C programming!\\n");\n    return 0;\n}`,
                expectedOutput:
                  "Step 1: Wake up!\nStep 2: Pack school bag\nStep 3: Learn C programming!",
              },
            ],
            keyTakeaways: [
              "A program is a step-by-step set of instructions for a computer.",
              "An algorithm is a clear plan of steps to solve a problem.",
              "Computers execute instructions in exact order from top to bottom.",
            ],
            topicTest: {
              id: "test-std5-l1",
              title: "Intro to Programming Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-5-1-1",
                  prompt: "What is a computer program?",
                  options: [
                    "A step-by-step set of instructions for a computer",
                    "A type of computer monitor",
                    "A video game controller",
                    "A random list of words",
                  ],
                  correctIndex: 0,
                  explanation: "A program is an ordered list of instructions that tells the computer what to do.",
                },
                {
                  id: "q-5-1-2",
                  prompt: "What do we call a clear, ordered plan of steps to solve a problem?",
                  options: ["A keyboard", "An algorithm", "A screen", "A battery"],
                  correctIndex: 1,
                  explanation: "An algorithm is a step-by-step procedure for solving a task.",
                },
                {
                  id: "q-5-1-3",
                  prompt: "In what order does a simple C program run lines inside main()?",
                  options: [
                    "Bottom to top",
                    "Random order",
                    "Top to bottom",
                    "Alphabetical order",
                  ],
                  correctIndex: 2,
                  explanation: "Statements execute sequentially from top to bottom.",
                },
              ],
            },
            activities: [
              {
                id: "act-std5-l1-quiz",
                orderIndex: 1,
                type: "QUIZ",
                title: "Algorithm Order Check",
                prompt: "Which sequence correctly prints a greeting before saying goodbye?",
                xpReward: 25,
                coinReward: 10,
                payloadJson: {
                  question: "Which instruction order makes logical sense?",
                  options: [
                    "1. Open book -> 2. Read page -> 3. Close book",
                    "1. Close book -> 2. Open book -> 3. Read page",
                    "1. Read page -> 2. Open book -> 3. Close book",
                  ],
                  correctIndex: 0,
                  explanation: "You must open the book before reading it!",
                },
              },
              {
                id: "act-std5-l1-arrange",
                orderIndex: 2,
                type: "CODE_ARRANGEMENT",
                title: "Order the Robot's Steps",
                prompt: "Arrange these C lines in the right top-to-bottom order.",
                xpReward: 30,
                coinReward: 15,
                payloadJson: {
                  lines: [
                    "#include <stdio.h>",
                    "int main() {",
                    '    printf("Ready!\\n");',
                    '    printf("Go!\\n");',
                    "    return 0;",
                    "}",
                  ],
                },
              },
              {
                id: "act-std5-l1-code",
                orderIndex: 3,
                type: "C_CODING",
                title: "Print Your Quest Motto",
                prompt: 'Write a C program that prints "Coding is fun!" on the screen.',
                xpReward: 40,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    printf("Replace me!\\n");\n    return 0;\n}\n',
                  'Change the text inside printf to "Coding is fun!\\n".',
                  [{ stdin: "", expectedOutput: "Coding is fun!", description: "Prints exact motto" }]
                ),
              },
            ],
          },
          {
            id: "std5-l2",
            orderIndex: 2,
            title: "What is C? Meet the Classic Language",
            summary: "Discover who created C, why it powers operating systems and robots, and run your first Hello World.",
            difficulty: "BEGINNER",
            estimatedMinutes: 15,
            xpReward: 60,
            coinReward: 25,
            syncSeq: 2,
            notesMarkdown: `### The Story of C
**C** was created in **1972** by **Dennis Ritchie** at Bell Labs. Even though it is over 50 years old, C is still everywhere!
- Space rockets and satellites use C.
- Smartwatches, robots, and microcontrollers run C.
- Operating systems like Windows, Linux, and macOS are built with C.
- Languages like Python, Java, and C++ were inspired by C!

### Compiled vs Spoken
When you write C code, a special translator called a **compiler** (like \`gcc\`) translates your C code into fast machine language (0s and 1s) that the CPU runs directly.`,
            examples: [
              {
                id: "std5-l2-ex1",
                title: "Classic Hello World in C",
                description: "The most famous first program in computer history!",
                code: `#include <stdio.h>\n\nint main() {\n    printf("Hello, C-Learn Quest!\\n");\n    return 0;\n}`,
                expectedOutput: "Hello, C-Learn Quest!",
              },
            ],
            keyTakeaways: [
              "C was created by Dennis Ritchie in 1972.",
              "A compiler translates C code into machine code.",
              "printf() displays text output on the screen.",
            ],
            topicTest: {
              id: "test-std5-l2",
              title: "What is C? Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-5-2-1",
                  prompt: "Who created the C programming language?",
                  options: ["Dennis Ritchie", "Albert Einstein", "Isaac Newton", "Ada Lovelace"],
                  correctIndex: 0,
                  explanation: "Dennis Ritchie created C at Bell Labs in 1972.",
                },
                {
                  id: "q-5-2-2",
                  prompt: "What tool converts your C source code into machine code?",
                  options: ["A compiler", "A paintbrush", "A spreadsheet", "A browser"],
                  correctIndex: 0,
                  explanation: "A C compiler (such as GCC) compiles C code into executable machine code.",
                },
                {
                  id: "q-5-2-3",
                  prompt: "Which function prints text to the screen in C?",
                  options: ["print_text()", "printf()", "echo()", "show()"],
                  correctIndex: 1,
                  explanation: "printf() stands for 'print formatted' and is provided by <stdio.h>.",
                },
              ],
            },
            activities: [
              {
                id: "act-std5-l2-puzzle",
                orderIndex: 1,
                type: "PUZZLE",
                title: "Fill in the Missing C Word",
                prompt: "Complete the blank to include the Standard Input/Output library.",
                xpReward: 25,
                coinReward: 10,
                payloadJson: {
                  template: "#include <_____.h>",
                  blankAnswer: "stdio",
                  choices: ["stdio", "math", "music", "draw"],
                  explanation: "stdio stands for Standard Input/Output.",
                },
              },
              {
                id: "act-std5-l2-code",
                orderIndex: 2,
                type: "C_CODING",
                title: "Say Hello, World!",
                prompt: 'Write a C program that prints exactly "Hello, World!"',
                xpReward: 40,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    // Write your printf here\n    return 0;\n}\n',
                  'Use printf("Hello, World!\\n"); inside main().',
                  [{ stdin: "", expectedOutput: "Hello, World!", description: "Exact greeting" }]
                ),
              },
            ],
          },
          {
            id: "std5-l3",
            orderIndex: 3,
            title: "Structure of a C Program",
            summary: "Master headers, main(), curly braces {}, semicolons ;, comments, and newline \\n.",
            difficulty: "BEGINNER",
            estimatedMinutes: 15,
            xpReward: 65,
            coinReward: 25,
            syncSeq: 3,
            notesMarkdown: `### Anatomy of Every C Program
Every C program has 5 key building blocks:
1. **Header File**: \`#include <stdio.h>\` gives us \`printf\` and \`scanf\`.
2. **Main Function**: \`int main() { ... }\` is the starting gate where execution begins.
3. **Curly Braces**: \`{\` and \`}\` wrap the body of \`main\`.
4. **Semicolons**: \`;\` ends every statement (just like a period ends a sentence!).
5. **Return Statement**: \`return 0;\` tells the computer "Everything finished with 0 errors!".

### Escape Sequences & Comments
- \`\\n\` starts a **new line**.
- \`\\t\` adds a **tab space**.
- \`// comment\` is a note for humans that the compiler ignores.`,
            examples: [
              {
                id: "std5-l3-ex1",
                title: "Drawing a Mini Rocket with printf",
                description: "Use \\n to print shapes across multiple lines!",
                code: `#include <stdio.h>\n\nint main() {\n    // My first ASCII rocket\n    printf("  /\\\\  \\n");\n    printf(" /  \\\\ \\n");\n    printf(" |C!| \\n");\n    printf(" |__| \\n");\n    return 0;\n}`,
                expectedOutput: "  /\\\n /  \\\n |C!|\n |__| ",
              },
            ],
            keyTakeaways: [
              "Every statement in C must end with a semicolon (;).",
              "Execution always starts inside int main().",
              "Use // for single-line comments and \\n for a new line.",
            ],
            topicTest: {
              id: "test-std5-l3",
              title: "Structure of a C Program Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-5-3-1",
                  prompt: "Which symbol MUST appear at the end of most C statements like printf?",
                  options: [":", ";", ".", "!"],
                  correctIndex: 1,
                  explanation: "Semicolon (;) terminates statements in C.",
                },
                {
                  id: "q-5-3-2",
                  prompt: "Where does a C program always start running?",
                  options: ["start()", "begin()", "main()", "hello()"],
                  correctIndex: 2,
                  explanation: "main() is the mandatory entry point of every C program.",
                },
                {
                  id: "q-5-3-3",
                  prompt: "What does \\n inside printf() do?",
                  options: [
                    "Prints the letter n",
                    "Moves to a new line",
                    "Deletes the line",
                    "Stops the program",
                  ],
                  correctIndex: 1,
                  explanation: "\\n is the newline escape character.",
                },
              ],
            },
            activities: [
              {
                id: "act-std5-l3-debug",
                orderIndex: 1,
                type: "DEBUG",
                title: "Squash the Missing Semicolon Bug",
                prompt: "This program won't compile! Fix the syntax bug so it prints 'Class 5 Rocks!'.",
                xpReward: 35,
                coinReward: 15,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    printf("Class 5 Rocks!\\n")\n    return 0;\n}\n',
                  "Add the missing semicolon ; after printf(...).",
                  [{ stdin: "", expectedOutput: "Class 5 Rocks!", description: "Compiles and prints cleanly" }]
                ),
              },
              {
                id: "act-std5-l3-code",
                orderIndex: 2,
                type: "C_CODING",
                title: "Two-Line Star Banner",
                prompt: 'Print "***" on line 1 and "C!" on line 2 using \\n.',
                xpReward: 40,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    // Print *** then newline then C!\n    return 0;\n}\n',
                  'Use printf("***\\nC!\\n");',
                  [{ stdin: "", expectedOutput: "***\nC!", description: "Two lines printed" }]
                ),
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CLASS 6: EXPLORER CODERS (Variables, Data Types, Input/Output, Operators)
  // =========================================================================
  {
    id: "track-std6",
    standardGrade: 6,
    title: "Class 6 — Explorer Coders",
    tierName: "Explorer",
    accentColor: "#0ea5e9",
    levels: [
      {
        id: "lvl-std6-1",
        orderIndex: 1,
        title: "Memory Boxes & Math",
        description: "Store numbers and letters in variables, read input with scanf, and calculate with operators.",
        icon: "🧭",
        lessons: [
          {
            id: "std6-l1",
            orderIndex: 1,
            title: "Variables and Data Types",
            summary: "Use int, float, and char to store whole numbers, decimals, and single characters.",
            difficulty: "BEGINNER",
            estimatedMinutes: 15,
            xpReward: 60,
            coinReward: 25,
            syncSeq: 4,
            notesMarkdown: `### Variables = Labeled Storage Boxes
A **variable** is a named box in computer memory where you can store data and change it later.

### Three Essential C Data Types
| Type | Stores | Example | Format Specifier |
|------|--------|---------|------------------|
| \`int\` | Whole numbers | \`int score = 95;\` | \`%d\` |
| \`float\` | Decimal numbers | \`float pi = 3.14;\` | \`%f\` |
| \`char\` | Single character (in single quotes!) | \`char grade = 'A';\` | \`%c\` |

### Naming Rules
- Start with a letter or \`_\` (e.g., \`age\`, \`top_score\`).
- Never start with a digit (\`1score\` is invalid!) and never use spaces.`,
            examples: [
              {
                id: "std6-l1-ex1",
                title: "Hero Stats Card",
                description: "Store integer, float, and character values and print them together.",
                code: `#include <stdio.h>\n\nint main() {\n    int level = 6;\n    float accuracy = 92.5;\n    char rank = 'S';\n    printf("Level: %d\\n", level);\n    printf("Accuracy: %.1f%%\\n", accuracy);\n    printf("Rank: %c\\n", rank);\n    return 0;\n}`,
                expectedOutput: "Level: 6\nAccuracy: 92.5%\nRank: S",
              },
            ],
            keyTakeaways: [
              "int holds whole numbers (%d), float holds decimals (%f), char holds 1 letter (%c).",
              "char values use single quotes like 'A'.",
              "Variable names cannot have spaces or start with a number.",
            ],
            topicTest: {
              id: "test-std6-l1",
              title: "Variables & Data Types Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-6-1-1",
                  prompt: "Which data type stores whole numbers like 42 or -7?",
                  options: ["char", "int", "float", "letter"],
                  correctIndex: 1,
                  explanation: "int (integer) stores whole numbers.",
                },
                {
                  id: "q-6-1-2",
                  prompt: "Which format specifier prints an int inside printf()?",
                  options: ["%c", "%s", "%d", "%f"],
                  correctIndex: 2,
                  explanation: "%d stands for decimal integer.",
                },
                {
                  id: "q-6-1-3",
                  prompt: "Which variable declaration is VALID in C?",
                  options: ["int 2score = 10;", "int my score = 10;", "int my_score = 10;", "char g = \"A\";"],
                  correctIndex: 2,
                  explanation: "my_score uses valid letters and underscore without spaces or leading digits.",
                },
              ],
            },
            activities: [
              {
                id: "act-std6-l1-quiz",
                orderIndex: 1,
                type: "QUIZ",
                title: "Pick the Right Box",
                prompt: "Choose the best C type to store a student's height in meters (e.g. 1.52).",
                xpReward: 25,
                coinReward: 10,
                payloadJson: {
                  question: "Which type holds 1.52 accurately?",
                  options: ["int", "float", "char", "void"],
                  correctIndex: 1,
                  explanation: "float stores floating-point decimal numbers.",
                },
              },
              {
                id: "act-std6-l1-code",
                orderIndex: 2,
                type: "C_CODING",
                title: "Store and Print Your Coins",
                prompt: 'Create an int variable coins = 120 and print "Coins: 120".',
                xpReward: 45,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int coins = 120;\n    // Print Coins: 120 using %d\n    return 0;\n}\n',
                  'Use printf("Coins: %d\\n", coins);',
                  [{ stdin: "", expectedOutput: "Coins: 120", description: "Prints Coins: 120" }]
                ),
              },
            ],
          },
          {
            id: "std6-l2",
            orderIndex: 2,
            title: "Input and Output (printf & scanf)",
            summary: "Make interactive C programs that ask the user for numbers with scanf() and reply!",
            difficulty: "BEGINNER",
            estimatedMinutes: 15,
            xpReward: 65,
            coinReward: 25,
            syncSeq: 5,
            notesMarkdown: `### Talking to the User
- **Output** (\`printf\`): sends data *out* to the screen.
- **Input** (\`scanf\`): reads data *in* from the keyboard.

### How \`scanf\` Works
\`\`\`c
int age;
scanf("%d", &age);
\`\`\`
Notice the \`&\` (address-of) symbol before \`age\`! It tells \`scanf\` *where* in memory the variable box lives so it can place the typed number inside.

### Formatting Decimals
Use \`%.2f\` in \`printf\` to show exactly 2 decimal places (e.g., \`12.50\`).`,
            examples: [
              {
                id: "std6-l2-ex1",
                title: "Interactive Double Machine",
                description: "Reads an integer from input and prints double its value.",
                code: `#include <stdio.h>\n\nint main() {\n    int x;\n    scanf("%d", &x);\n    printf("Double is %d\\n", x * 2);\n    return 0;\n}`,
                expectedOutput: "Double is 14",
                stdinSample: "7",
              },
            ],
            keyTakeaways: [
              "scanf reads keyboard input into variables.",
              "Always put & before numeric/char variables in scanf (like &x).",
              "%.2f formats a float to 2 decimal places.",
            ],
            topicTest: {
              id: "test-std6-l2",
              title: "Input & Output Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-6-2-1",
                  prompt: "Which symbol must go before an int variable in scanf(\"%d\", ___num)?",
                  options: ["*", "&", "#", "$"],
                  correctIndex: 1,
                  explanation: "& gives scanf the memory address of num.",
                },
                {
                  id: "q-6-2-2",
                  prompt: "What does printf(\"%.2f\", 3.14159) print?",
                  options: ["3.14159", "3.14", "3", "3.1"],
                  correctIndex: 1,
                  explanation: "%.2f rounds/displays 2 digits after the decimal point.",
                },
                {
                  id: "q-6-2-3",
                  prompt: "Which header provides both printf and scanf?",
                  options: ["<stdlib.h>", "<string.h>", "<stdio.h>", "<math.h>"],
                  correctIndex: 2,
                  explanation: "stdio.h contains standard input and output functions.",
                },
              ],
            },
            activities: [
              {
                id: "act-std6-l2-debug",
                orderIndex: 1,
                type: "DEBUG",
                title: "Fix the Missing & in scanf",
                prompt: "The program forgets & before score in scanf. Fix it so input 25 prints 'Score=25'!",
                xpReward: 40,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int score = 0;\n    scanf("%d", score);\n    printf("Score=%d\\n", score);\n    return 0;\n}\n',
                  "Change score in scanf to &score.",
                  [{ stdin: "25", expectedOutput: "Score=25", description: "Reads 25 properly" }]
                ),
              },
              {
                id: "act-std6-l2-code",
                orderIndex: 2,
                type: "C_CODING",
                title: "Echo + 10 Calculator",
                prompt: "Read an integer n with scanf and print n + 10.",
                xpReward: 45,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    // print n + 10\n    return 0;\n}\n',
                  'Use printf("%d\\n", n + 10);',
                  [
                    { stdin: "5", expectedOutput: "15", description: "5 + 10 = 15" },
                    { stdin: "30", expectedOutput: "40", description: "30 + 10 = 40" },
                  ]
                ),
              },
            ],
          },
          {
            id: "std6-l3",
            orderIndex: 3,
            title: "Operators in C",
            summary: "Use arithmetic (+, -, *, /, %), relational (<, >, ==), and assignment (+=) operators.",
            difficulty: "BEGINNER",
            estimatedMinutes: 15,
            xpReward: 70,
            coinReward: 30,
            syncSeq: 6,
            notesMarkdown: `### Arithmetic Operators
- \`+\` Addition, \`-\` Subtraction, \`*\` Multiplication
- \`/\` Division (**watch out**: \`7 / 2\` with integers gives \`3\`!)
- \`%\` **Modulo** (remainder): \`7 % 2\` gives \`1\`! Great for checking even/odd!

### Relational Operators (True = 1, False = 0)
- \`==\` Equal to (two equals!)
- \`!=\` Not equal to
- \`<\`, \`>\`, \`<=\`, \`>=\``,
            examples: [
              {
                id: "std6-l3-ex1",
                title: "Pizza Slices & Remainder",
                description: "Divide 17 slices among 5 friends and see how many are left over!",
                code: `#include <stdio.h>\n\nint main() {\n    int slices = 17, friends = 5;\n    printf("Each gets: %d\\n", slices / friends);\n    printf("Leftover: %d\\n", slices % friends);\n    return 0;\n}`,
                expectedOutput: "Each gets: 3\nLeftover: 2",
              },
            ],
            keyTakeaways: [
              "Integer division drops the decimal part (e.g., 7 / 2 == 3).",
              "Modulo (%) returns the remainder (e.g., 7 % 2 == 1).",
              "Use == to compare two values, and = to assign a value.",
            ],
            topicTest: {
              id: "test-std6-l3",
              title: "Operators Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-6-3-1",
                  prompt: "What is the result of 13 % 5 in C?",
                  options: ["2", "3", "5", "8"],
                  correctIndex: 1,
                  explanation: "13 divided by 5 is 2 with a remainder of 3.",
                },
                {
                  id: "q-6-3-2",
                  prompt: "What does 9 / 2 evaluate to when both 9 and 2 are int?",
                  options: ["4.5", "4", "5", "1"],
                  correctIndex: 1,
                  explanation: "Integer division truncates the fractional part, leaving 4.",
                },
                {
                  id: "q-6-3-3",
                  prompt: "Which operator checks if two numbers are equal?",
                  options: ["=", "==", "!=", "<>"],
                  correctIndex: 1,
                  explanation: "== compares equality; = assigns a value.",
                },
              ],
            },
            activities: [
              {
                id: "act-std6-l3-puzzle",
                orderIndex: 1,
                type: "PUZZLE",
                title: "Modulo Mystery",
                prompt: "If int x = 20 % 6;, what value is stored in x?",
                xpReward: 30,
                coinReward: 15,
                payloadJson: {
                  template: "20 % 6 = _____",
                  blankAnswer: "2",
                  choices: ["2", "3", "4", "6"],
                  explanation: "6 goes into 20 three times (18), leaving remainder 2.",
                },
              },
              {
                id: "act-std6-l3-code",
                orderIndex: 2,
                type: "C_CODING",
                title: "Rectangle Area & Perimeter",
                prompt: "Read length and width (two ints), then print 'Area=X' on line 1.",
                xpReward: 50,
                coinReward: 25,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int l, w;\n    scanf("%d %d", &l, &w);\n    // print Area=<l*w>\n    return 0;\n}\n',
                  'Use printf("Area=%d\\n", l * w);',
                  [
                    { stdin: "5 4", expectedOutput: "Area=20", description: "5 x 4 = 20" },
                    { stdin: "8 3", expectedOutput: "Area=24", description: "8 x 3 = 24" },
                  ]
                ),
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CLASS 7: BUILDER CODERS (Conditionals, Switch, Loops)
  // =========================================================================
  {
    id: "track-std7",
    standardGrade: 7,
    title: "Class 7 — Builder Coders",
    tierName: "Builder",
    accentColor: "#8b5cf6",
    levels: [
      {
        id: "lvl-std7-1",
        orderIndex: 1,
        title: "Decisions & Loops",
        description: "Teach programs to make smart choices with if/else/switch and repeat tasks with loops.",
        icon: "🛠️",
        lessons: [
          {
            id: "std7-l1",
            orderIndex: 1,
            title: "Conditional Statements (if, else if, else)",
            summary: "Make programs branch based on conditions and logical operators (&&, ||, !).",
            difficulty: "BEGINNER",
            estimatedMinutes: 16,
            xpReward: 70,
            coinReward: 30,
            syncSeq: 7,
            notesMarkdown: `### Making Choices in C
Programs often need to choose a path:
\`\`\`c
if (score >= 90) {
    printf("Gold Star!\\n");
} else if (score >= 70) {
    printf("Great Job!\\n");
} else {
    printf("Keep Practicing!\\n");
}
\`\`\`

### Logical Operators
- \`&&\` (**AND**): both conditions must be true (\`age >= 10 && age <= 16\`)
- \`||\` (**OR**): at least one condition is true
- \`!\` (**NOT**): flips true to false and false to true`,
            examples: [
              {
                id: "std7-l1-ex1",
                title: "Pass or Retry Checker",
                description: "Checks if a quiz score passes the 70-mark bar.",
                code: `#include <stdio.h>\n\nint main() {\n    int score = 78;\n    if (score >= 70) {\n        printf("Unlocked Next Level!\\n");\n    } else {\n        printf("Try Again!\\n");\n    }\n    return 0;\n}`,
                expectedOutput: "Unlocked Next Level!",
              },
            ],
            keyTakeaways: [
              "if checks a condition inside parentheses ().",
              "else if adds extra conditions when earlier ones are false.",
              "&& means AND, || means OR, ! means NOT.",
            ],
            topicTest: {
              id: "test-std7-l1",
              title: "Conditionals Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-7-1-1",
                  prompt: "Which operator means logical AND in C?",
                  options: ["&", "&&", "||", "AND"],
                  correctIndex: 1,
                  explanation: "&& checks if both left and right conditions are true.",
                },
                {
                  id: "q-7-1-2",
                  prompt: "If int x = 5;, what prints for: if (x > 10) printf(\"Big\"); else printf(\"Small\");?",
                  options: ["Big", "Small", "Nothing", "Error"],
                  correctIndex: 1,
                  explanation: "5 > 10 is false, so the else branch runs.",
                },
                {
                  id: "q-7-1-3",
                  prompt: "Which condition is true when n is between 1 and 10 inclusive?",
                  options: [
                    "n >= 1 || n <= 10",
                    "n >= 1 && n <= 10",
                    "1 <= n <= 10",
                    "n == 1 && n == 10",
                  ],
                  correctIndex: 1,
                  explanation: "In C, combine two comparisons using &&.",
                },
              ],
            },
            activities: [
              {
                id: "act-std7-l1-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Positive, Negative, or Zero",
                prompt: 'Read int n. Print "Positive", "Negative", or "Zero".',
                xpReward: 50,
                coinReward: 25,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    // Write if / else if / else\n    return 0;\n}\n',
                  "Check n > 0, else if (n < 0), else Zero.",
                  [
                    { stdin: "9", expectedOutput: "Positive", description: "9 is positive" },
                    { stdin: "-3", expectedOutput: "Negative", description: "-3 is negative" },
                    { stdin: "0", expectedOutput: "Zero", description: "0 is zero" },
                  ]
                ),
              },
            ],
          },
          {
            id: "std7-l2",
            orderIndex: 2,
            title: "Switch-Case Menus",
            summary: "Build clean multi-choice menus using switch, case, break, and default.",
            difficulty: "BEGINNER",
            estimatedMinutes: 14,
            xpReward: 70,
            coinReward: 25,
            syncSeq: 8,
            notesMarkdown: `### Clean Multi-Option Choices with \`switch\`
When comparing one variable against exact constant numbers or characters, \`switch\` is neat and readable:
\`\`\`c
switch (choice) {
    case 1: printf("Start\\n"); break;
    case 2: printf("Help\\n"); break;
    default: printf("Invalid\\n");
}
\`\`\`
**Don't forget \`break;\`!** Without \`break;\`, C falls through into the next case!`,
            examples: [
              {
                id: "std7-l2-ex1",
                title: "Day Number to Name",
                description: "Maps 1..3 to weekday names using switch-case.",
                code: `#include <stdio.h>\n\nint main() {\n    int day = 2;\n    switch (day) {\n        case 1: printf("Monday\\n"); break;\n        case 2: printf("Tuesday\\n"); break;\n        case 3: printf("Wednesday\\n"); break;\n        default: printf("Other\\n");\n    }\n    return 0;\n}`,
                expectedOutput: "Tuesday",
              },
            ],
            keyTakeaways: [
              "switch works with integer and char values.",
              "Always end each case with break; to prevent fall-through.",
              "default handles any value not matched by a case.",
            ],
            topicTest: {
              id: "test-std7-l2",
              title: "Switch-Case Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-7-2-1",
                  prompt: "What happens if you omit break; at the end of a switch case?",
                  options: [
                    "Compile error",
                    "Execution falls through to the next case",
                    "Program exits immediately",
                    "Nothing happens",
                  ],
                  correctIndex: 1,
                  explanation: "Without break;, C continues executing the statements of the following case.",
                },
                {
                  id: "q-7-2-2",
                  prompt: "Which keyword catches all unmatched values in a switch?",
                  options: ["else", "catch", "default", "other"],
                  correctIndex: 2,
                  explanation: "default runs when none of the cases match.",
                },
              ],
            },
            activities: [
              {
                id: "act-std7-l2-debug",
                orderIndex: 1,
                type: "DEBUG",
                title: "Stop the Fall-Through Bug",
                prompt: "Choice 1 prints both 'One' and 'Two'! Add break; statements so choice 1 prints only 'One'.",
                xpReward: 40,
                coinReward: 20,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int c = 1;\n    switch (c) {\n        case 1: printf("One\\n");\n        case 2: printf("Two\\n");\n        default: printf("Other\\n");\n    }\n    return 0;\n}\n',
                  "Put break; after each case's printf.",
                  [{ stdin: "", expectedOutput: "One", description: "Prints only One" }]
                ),
              },
            ],
          },
          {
            id: "std7-l3",
            orderIndex: 3,
            title: "Loops (for, while, do-while)",
            summary: "Repeat actions automatically, sum series, and print multiplication tables.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 18,
            xpReward: 80,
            coinReward: 35,
            syncSeq: 9,
            notesMarkdown: `### Repeating Tasks Without Copy-Pasting
A **loop** repeats a block of code while a condition stays true.

### The \`for\` Loop (Best when you know the count)
\`\`\`c
for (int i = 1; i <= 5; i++) {
    printf("%d ", i);
}
// Output: 1 2 3 4 5
\`\`\`

### The \`while\` Loop (Best when waiting for a condition)
\`\`\`c
int i = 1;
while (i <= 3) {
    printf("Hi!\\n");
    i++;
}
\`\`\`

### \`do-while\` Loop
Runs the body **at least once** before checking the condition at the bottom.`,
            examples: [
              {
                id: "std7-l3-ex1",
                title: "Sum of 1 to 5",
                description: "Accumulate numbers using a for loop.",
                code: `#include <stdio.h>\n\nint main() {\n    int sum = 0;\n    for (int i = 1; i <= 5; i++) {\n        sum += i;\n    }\n    printf("Sum=%d\\n", sum);\n    return 0;\n}`,
                expectedOutput: "Sum=15",
              },
            ],
            keyTakeaways: [
              "for(init; condition; update) is ideal for counted repetition.",
              "while checks the condition before each iteration.",
              "do-while always runs at least once.",
            ],
            topicTest: {
              id: "test-std7-l3",
              title: "Loops Mastery Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-7-3-1",
                  prompt: "How many times does for(int i = 0; i < 4; i++) execute?",
                  options: ["3", "4", "5", "0"],
                  correctIndex: 1,
                  explanation: "i takes values 0, 1, 2, 3 — four iterations total.",
                },
                {
                  id: "q-7-3-2",
                  prompt: "Which loop guarantees the body executes at least once?",
                  options: ["for", "while", "do-while", "if"],
                  correctIndex: 2,
                  explanation: "do-while checks its condition at the end of the first iteration.",
                },
                {
                  id: "q-7-3-3",
                  prompt: "What does i++ mean?",
                  options: ["Multiply i by 2", "Add 1 to i", "Reset i to 0", "Subtract 1"],
                  correctIndex: 1,
                  explanation: "++ is the increment operator (adds 1).",
                },
              ],
            },
            activities: [
              {
                id: "act-std7-l3-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Countdown Rocket Launch",
                prompt: "Read integer n, and print numbers from n down to 1 separated by spaces (e.g. for 3: '3 2 1').",
                xpReward: 55,
                coinReward: 25,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    // loop from n down to 1\n    return 0;\n}\n',
                  "Use for(int i = n; i >= 1; i--) and handle spaces cleanly.",
                  [
                    { stdin: "3", expectedOutput: "3 2 1", description: "Countdown from 3" },
                    { stdin: "5", expectedOutput: "5 4 3 2 1", description: "Countdown from 5" },
                  ]
                ),
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CLASS 8: CHALLENGER CODERS (Arrays, Strings, Nested Loops Problem Solving)
  // =========================================================================
  {
    id: "track-std8",
    standardGrade: 8,
    title: "Class 8 — Challenger Coders",
    tierName: "Challenger",
    accentColor: "#f59e0b",
    levels: [
      {
        id: "lvl-std8-1",
        orderIndex: 1,
        title: "Arrays, Strings & Patterns",
        description: "Store lists of data with arrays, manipulate text with C strings, and solve nested-loop puzzles.",
        icon: "⚡",
        lessons: [
          {
            id: "std8-l1",
            orderIndex: 1,
            title: "Arrays in C",
            summary: "Store multiple items of the same type using zero-indexed arrays.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 18,
            xpReward: 80,
            coinReward: 35,
            syncSeq: 10,
            notesMarkdown: `### One Name, Many Values
An **array** stores multiple items of the same data type side-by-side in memory:
\`\`\`c
int marks[4] = {85, 90, 78, 92};
\`\`\`

### Zero-Based Indexing
In C, array indices **start at 0**!
- \`marks[0]\` is \`85\`
- \`marks[3]\` is \`92\`
- Accessing \`marks[4]\` is out of bounds (a bug!).`,
            examples: [
              {
                id: "std8-l1-ex1",
                title: "Find Maximum Score in Array",
                description: "Scan an array with a loop to find the highest number.",
                code: `#include <stdio.h>\n\nint main() {\n    int arr[5] = {12, 45, 7, 89, 23};\n    int max = arr[0];\n    for (int i = 1; i < 5; i++) {\n        if (arr[i] > max) max = arr[i];\n    }\n    printf("Max=%d\\n", max);\n    return 0;\n}`,
                expectedOutput: "Max=89",
              },
            ],
            keyTakeaways: [
              "Arrays hold fixed-size lists of the same data type.",
              "The first element is always at index 0; the last is at size - 1.",
              "for loops pair naturally with arrays to sum, search, or find max.",
            ],
            topicTest: {
              id: "test-std8-l1",
              title: "Arrays Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-8-1-1",
                  prompt: "In int a[5] = {10, 20, 30, 40, 50}; what is a[2]?",
                  options: ["10", "20", "30", "40"],
                  correctIndex: 2,
                  explanation: "Index 0=10, 1=20, 2=30.",
                },
                {
                  id: "q-8-1-2",
                  prompt: "What is the valid index range for int nums[6]?",
                  options: ["1 to 6", "0 to 5", "0 to 6", "1 to 5"],
                  correctIndex: 1,
                  explanation: "An array of length 6 has indices 0, 1, 2, 3, 4, 5.",
                },
              ],
            },
            activities: [
              {
                id: "act-std8-l1-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Sum of 5 Array Elements",
                prompt: "Read 5 integers into an array and print 'Sum=X'.",
                xpReward: 60,
                coinReward: 30,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int a[5], sum = 0;\n    for (int i = 0; i < 5; i++) {\n        scanf("%d", &a[i]);\n    }\n    // compute sum and print Sum=...\n    return 0;\n}\n',
                  "Loop i from 0 to 4 and add a[i] to sum.",
                  [{ stdin: "2 4 6 8 10", expectedOutput: "Sum=30", description: "Sums 5 numbers" }]
                ),
              },
            ],
          },
          {
            id: "std8-l2",
            orderIndex: 2,
            title: "Strings in C",
            summary: "Work with character arrays, the null terminator '\\0', and <string.h> functions.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 18,
            xpReward: 85,
            coinReward: 35,
            syncSeq: 11,
            notesMarkdown: `### Strings Are \`char\` Arrays Ending With \`'\\0'\`
C stores text as an array of characters terminated by a special null character \`'\\0'\`:
\`\`\`c
char name[20] = "Aarav";
printf("Hello %s!\\n", name);
\`\`\`

### Handy \`<string.h>\` Functions
- \`strlen(s)\` — returns length of string (excluding \`'\\0'\`)
- \`strcpy(dest, src)\` — copies \`src\` into \`dest\`
- \`strcmp(a, b)\` — returns \`0\` if both strings are identical`,
            examples: [
              {
                id: "std8-l2-ex1",
                title: "Measure String Length",
                description: "Use strlen() from <string.h> to count characters.",
                code: `#include <stdio.h>\n#include <string.h>\n\nint main() {\n    char word[] = "CLearn";\n    printf("Length=%d\\n", (int)strlen(word));\n    return 0;\n}`,
                expectedOutput: "Length=6",
              },
            ],
            keyTakeaways: [
              "C strings end with the null character '\\0'.",
              "Use %s with printf to print a string.",
              "strcmp(a, b) == 0 checks if two strings match.",
            ],
            topicTest: {
              id: "test-std8-l2",
              title: "Strings Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-8-2-1",
                  prompt: "Which character automatically marks the end of a C string?",
                  options: ["\\n", "\\0", "\\t", "EOF"],
                  correctIndex: 1,
                  explanation: "The null terminator '\\0' marks the end of a string in memory.",
                },
                {
                  id: "q-8-2-2",
                  prompt: "What does strcmp(\"cat\", \"cat\") return?",
                  options: ["1", "-1", "0", "3"],
                  correctIndex: 2,
                  explanation: "strcmp returns 0 when two strings are equal.",
                },
              ],
            },
            activities: [
              {
                id: "act-std8-l2-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Count Vowels in a Word",
                prompt: "Read a lowercase word (no spaces) and print 'Vowels=X'.",
                xpReward: 65,
                coinReward: 30,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n#include <string.h>\n\nint main() {\n    char s[64];\n    scanf("%63s", s);\n    int count = 0;\n    // count a, e, i, o, u\n    printf("Vowels=%d\\n", count);\n    return 0;\n}\n',
                  "Loop i from 0 to strlen(s)-1 and check s[i] == 'a' || ...",
                  [
                    { stdin: "education", expectedOutput: "Vowels=5", description: "education has 5 vowels" },
                    { stdin: "code", expectedOutput: "Vowels=2", description: "code has 2 vowels" },
                  ]
                ),
              },
            ],
          },
          {
            id: "std8-l3",
            orderIndex: 3,
            title: "Basic Problem-Solving & Nested Loops",
            summary: "Break problems into steps, print patterns with nested loops, and check prime numbers.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 20,
            xpReward: 90,
            coinReward: 40,
            syncSeq: 12,
            notesMarkdown: `### Thinking Like a Problem Solver
1. **Understand inputs & outputs**
2. **Trace a small example by hand**
3. **Write the loop/condition logic**
4. **Test edge cases (0, 1, negative numbers)**

### Nested Loops
A loop inside another loop creates grids and triangles!
Outer loop = **rows**, Inner loop = **columns**.`,
            examples: [
              {
                id: "std8-l3-ex1",
                title: "Right-Angled Star Triangle",
                description: "Outer loop controls rows 1..4; inner loop prints stars.",
                code: `#include <stdio.h>\n\nint main() {\n    for (int r = 1; r <= 4; r++) {\n        for (int c = 1; c <= r; c++) {\n            printf("*");\n        }\n        printf("\\n");\n    }\n    return 0;\n}`,
                expectedOutput: "*\n**\n***\n****",
              },
            ],
            keyTakeaways: [
              "Nested loops use an outer row loop and an inner column loop.",
              "Always trace small examples before coding.",
              "Test boundary values like 0, 1, and large inputs.",
            ],
            topicTest: {
              id: "test-std8-l3",
              title: "Problem-Solving Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-8-3-1",
                  prompt: "If an outer loop runs 3 times and an inner loop runs 4 times, how many total times does the inner body run?",
                  options: ["7", "12", "3", "4"],
                  correctIndex: 1,
                  explanation: "3 rows x 4 columns = 12 inner executions.",
                },
                {
                  id: "q-8-3-2",
                  prompt: "Which number is NOT a prime number?",
                  options: ["2", "3", "5", "1"],
                  correctIndex: 3,
                  explanation: "1 has only one factor, so by definition 1 is not prime.",
                },
              ],
            },
            activities: [
              {
                id: "act-std8-l3-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Factorial Calculator",
                prompt: "Read n (0 <= n <= 10) and print 'Fact=X' (e.g. 5! = 120).",
                xpReward: 70,
                coinReward: 35,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    long long fact = 1;\n    // multiply 1..n\n    printf("Fact=%lld\\n", fact);\n    return 0;\n}\n',
                  "Loop i from 1 to n and do fact *= i;",
                  [
                    { stdin: "5", expectedOutput: "Fact=120", description: "5! = 120" },
                    { stdin: "0", expectedOutput: "Fact=1", description: "0! = 1" },
                  ]
                ),
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CLASS 9: ARCHITECT CODERS (Functions, Recursion, Pointers Intro)
  // =========================================================================
  {
    id: "track-std9",
    standardGrade: 9,
    title: "Class 9 — Architect Coders",
    tierName: "Architect",
    accentColor: "#ec4899",
    levels: [
      {
        id: "lvl-std9-1",
        orderIndex: 1,
        title: "Functions & Pointers",
        description: "Organize big programs into reusable functions and unlock the power of memory pointers.",
        icon: "📐",
        lessons: [
          {
            id: "std9-l1",
            orderIndex: 1,
            title: "Functions in C",
            summary: "Write modular, reusable functions with parameters and return values.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 18,
            xpReward: 90,
            coinReward: 40,
            syncSeq: 13,
            notesMarkdown: `### Why Functions?
Instead of cramming 200 lines into \`main()\`, split work into focused **functions**:
\`\`\`c
int add(int a, int b) {
    return a + b;
}
\`\`\`
- **Return type**: \`int\` (or \`void\` if it returns nothing)
- **Parameters**: \`(int a, int b)\` receive inputs
- **Call**: \`int s = add(4, 9);\``,
            examples: [
              {
                id: "std9-l1-ex1",
                title: "Square Helper Function",
                description: "Define square(int n) and call it from main().",
                code: `#include <stdio.h>\n\nint square(int n) {\n    return n * n;\n}\n\nint main() {\n    printf("Square of 7 is %d\\n", square(7));\n    return 0;\n}`,
                expectedOutput: "Square of 7 is 49",
              },
            ],
            keyTakeaways: [
              "Functions break large programs into reusable building blocks.",
              "void functions perform an action without returning a value.",
              "Parameters receive copies of arguments (pass-by-value).",
            ],
            topicTest: {
              id: "test-std9-l1",
              title: "Functions Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-9-1-1",
                  prompt: "Which return type is used when a function returns NO value?",
                  options: ["null", "empty", "void", "int"],
                  correctIndex: 2,
                  explanation: "void indicates a function returns nothing.",
                },
                {
                  id: "q-9-1-2",
                  prompt: "What is a function prototype?",
                  options: [
                    "A declaration of a function's name, return type, and parameters before main",
                    "A deleted function",
                    "A loop inside a function",
                    "A comment",
                  ],
                  correctIndex: 0,
                  explanation: "Prototypes tell the compiler about a function before it is called.",
                },
              ],
            },
            activities: [
              {
                id: "act-std9-l1-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Write maxOfTwo Function",
                prompt: "Implement int maxOfTwo(int a, int b) and print the larger of two input ints.",
                xpReward: 70,
                coinReward: 35,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint maxOfTwo(int a, int b) {\n    // return larger\n    return 0;\n}\n\nint main() {\n    int x, y;\n    scanf("%d %d", &x, &y);\n    printf("%d\\n", maxOfTwo(x, y));\n    return 0;\n}\n',
                  "return (a > b) ? a : b;",
                  [
                    { stdin: "12 27", expectedOutput: "27", description: "max(12, 27)" },
                    { stdin: "99 14", expectedOutput: "99", description: "max(99, 14)" },
                  ]
                ),
              },
            ],
          },
          {
            id: "std9-l2",
            orderIndex: 2,
            title: "Pointers Fundamentals",
            summary: "Understand memory addresses (&), pointer variables (*), and dereferencing.",
            difficulty: "ADVANCED",
            estimatedMinutes: 20,
            xpReward: 100,
            coinReward: 45,
            syncSeq: 14,
            notesMarkdown: `### What is a Pointer?
Every variable lives at a numbered address in RAM. A **pointer** is a variable that stores a memory address!
\`\`\`c
int score = 42;
int *ptr = &score; // ptr holds address of score
printf("%d\\n", *ptr); // *ptr reads 42 (dereferencing)
*ptr = 99;            // updates score to 99!
\`\`\`

### Why Pointers Matter
- Pass-by-reference: allow functions (like \`swap(&a, &b)\`) to modify caller variables.
- Fast work with arrays, strings, and dynamic memory.`,
            examples: [
              {
                id: "std9-l2-ex1",
                title: "Swap Two Numbers Using Pointers",
                description: "Classic pointer swap function modifying variables in main().",
                code: `#include <stdio.h>\n\nvoid swap(int *a, int *b) {\n    int temp = *a;\n    *a = *b;\n    *b = temp;\n}\n\nint main() {\n    int x = 10, y = 25;\n    swap(&x, &y);\n    printf("x=%d y=%d\\n", x, y);\n    return 0;\n}`,
                expectedOutput: "x=25 y=10",
              },
            ],
            keyTakeaways: [
              "& gets the memory address of a variable.",
              "int *p declares a pointer to an int.",
              "*p accesses or modifies the value stored at that address.",
            ],
            topicTest: {
              id: "test-std9-l2",
              title: "Pointers Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-9-2-1",
                  prompt: "What does the & operator return when placed before a variable?",
                  options: ["Its value", "Its memory address", "Its size", "Its type"],
                  correctIndex: 1,
                  explanation: "& is the address-of operator.",
                },
                {
                  id: "q-9-2-2",
                  prompt: "If int x = 5; int *p = &x; *p = 12; what is x now?",
                  options: ["5", "12", "0", "Address of p"],
                  correctIndex: 1,
                  explanation: "Modifying *p changes the value at x's address, so x becomes 12.",
                },
              ],
            },
            activities: [
              {
                id: "act-std9-l2-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Triple Value via Pointer",
                prompt: "Write void triple(int *p) that multiplies *p by 3. Read n, call triple(&n), print n.",
                xpReward: 75,
                coinReward: 35,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nvoid triple(int *p) {\n    // multiply *p by 3\n}\n\nint main() {\n    int n;\n    scanf("%d", &n);\n    triple(&n);\n    printf("%d\\n", n);\n    return 0;\n}\n',
                  "*p = (*p) * 3;",
                  [
                    { stdin: "4", expectedOutput: "12", description: "4 * 3 = 12" },
                    { stdin: "9", expectedOutput: "27", description: "9 * 3 = 27" },
                  ]
                ),
              },
            ],
          },
        ],
      },
    ],
  },

  // =========================================================================
  // CLASS 10: MASTER CODERS (Structures, Pointer+Struct, Capstone)
  // =========================================================================
  {
    id: "track-std10",
    standardGrade: 10,
    title: "Class 10 — Master Coders",
    tierName: "Master",
    accentColor: "#6366f1",
    levels: [
      {
        id: "lvl-std10-1",
        orderIndex: 1,
        title: "Structures & Capstone Problem-Solving",
        description: "Design custom data models with struct, combine pointers with structs, and solve classic algorithms.",
        icon: "🚀",
        lessons: [
          {
            id: "std10-l1",
            orderIndex: 1,
            title: "Structures (struct) in C",
            summary: "Group related fields like name, roll number, and marks into custom data types.",
            difficulty: "INTERMEDIATE",
            estimatedMinutes: 20,
            xpReward: 100,
            coinReward: 45,
            syncSeq: 15,
            notesMarkdown: `### Modeling Real-World Objects with \`struct\`
An array stores items of the *same* type. A **struct** bundles different types together under one roof!
\`\`\`c
struct Student {
    char name[32];
    int grade;
    float marks;
};
\`\`\`
Access members with the dot operator \`.\`:
\`\`\`c
struct Student s1 = {"Maya", 10, 94.5};
printf("%s scored %.1f\\n", s1.name, s1.marks);
\`\`\``,
            examples: [
              {
                id: "std10-l1-ex1",
                title: "Student Record Struct",
                description: "Create and display a Student struct record.",
                code: `#include <stdio.h>\n\nstruct Student {\n    char name[32];\n    int xp;\n};\n\nint main() {\n    struct Student s = {"Rohan", 450};\n    printf("%s has %d XP\\n", s.name, s.xp);\n    return 0;\n}`,
                expectedOutput: "Rohan has 450 XP",
              },
            ],
            keyTakeaways: [
              "struct groups multiple fields of different types into one custom type.",
              "Use the dot operator (.) to access fields of a struct variable.",
              "Use the arrow operator (->) when accessing fields via a struct pointer.",
            ],
            topicTest: {
              id: "test-std10-l1",
              title: "Structures Checkpoint",
              passPercent: 70,
              questions: [
                {
                  id: "q-10-1-1",
                  prompt: "Which operator accesses a field of a normal struct variable s?",
                  options: ["->", ".", "::", "&"],
                  correctIndex: 1,
                  explanation: "The dot operator (s.field) accesses members of a struct value.",
                },
                {
                  id: "q-10-1-2",
                  prompt: "Which operator accesses a field through a struct pointer ptr?",
                  options: [".", "->", "*", "&"],
                  correctIndex: 1,
                  explanation: "ptr->field is shorthand for (*ptr).field.",
                },
              ],
            },
            activities: [
              {
                id: "act-std10-l1-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Point Distance Squared",
                prompt: "Given struct Point { int x; int y; }, read x and y and print 'DistSq=X' (x*x + y*y).",
                xpReward: 80,
                coinReward: 40,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nstruct Point {\n    int x;\n    int y;\n};\n\nint main() {\n    struct Point p;\n    scanf("%d %d", &p.x, &p.y);\n    // print DistSq=<p.x*p.x + p.y*p.y>\n    return 0;\n}\n',
                  'printf("DistSq=%d\\n", p.x * p.x + p.y * p.y);',
                  [
                    { stdin: "3 4", expectedOutput: "DistSq=25", description: "3^2 + 4^2 = 25" },
                    { stdin: "5 12", expectedOutput: "DistSq=169", description: "5^2 + 12^2 = 169" },
                  ]
                ),
              },
            ],
          },
          {
            id: "std10-l2",
            orderIndex: 2,
            title: "Problem-Solving Capstone: Sorting & Search",
            summary: "Combine arrays, functions, and pointers to sort scores and search efficiently.",
            difficulty: "ADVANCED",
            estimatedMinutes: 25,
            xpReward: 120,
            coinReward: 55,
            syncSeq: 16,
            notesMarkdown: `### Putting Everything Together
In Class 10, you combine **arrays**, **loops**, **functions**, **pointers**, and **structs** to build real algorithms:
- **Linear Search**: scan from index \`0\` to \`n-1\` to find a target.
- **Bubble Sort**: compare adjacent items and swap if out of order until sorted!

### Complexity Intuition
Bubble Sort takes roughly $n^2$ comparisons for $n$ items, while Binary Search on sorted data finds an item in $\\log_2(n)$ steps!`,
            examples: [
              {
                id: "std10-l2-ex1",
                title: "Bubble Sort 4 Numbers",
                description: "Sorts an integer array in ascending order.",
                code: `#include <stdio.h>\n\nint main() {\n    int a[4] = {40, 10, 30, 20};\n    for (int i = 0; i < 4; i++) {\n        for (int j = 0; j < 3 - i; j++) {\n            if (a[j] > a[j + 1]) {\n                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;\n            }\n        }\n    }\n    printf("%d %d %d %d\\n", a[0], a[1], a[2], a[3]);\n    return 0;\n}`,
                expectedOutput: "10 20 30 40",
              },
            ],
            keyTakeaways: [
              "Swapping two items requires a temporary variable.",
              "Sorting prepares arrays for fast searching and ranking.",
              "Clean modular functions make complex problems easy to test.",
            ],
            topicTest: {
              id: "test-std10-l2",
              title: "Capstone Algorithms Test",
              passPercent: 70,
              questions: [
                {
                  id: "q-10-2-1",
                  prompt: "What is required before running Binary Search on an array?",
                  options: [
                    "The array must be sorted",
                    "All numbers must be negative",
                    "The array must contain strings",
                    "Length must be 10",
                  ],
                  correctIndex: 0,
                  explanation: "Binary search relies on sorted order to discard half the array each step.",
                },
                {
                  id: "q-10-2-2",
                  prompt: "In Bubble Sort, what happens when a[j] > a[j + 1] (for ascending order)?",
                  options: [
                    "Stop sorting",
                    "Swap a[j] and a[j + 1]",
                    "Delete a[j]",
                    "Multiply them",
                  ],
                  correctIndex: 1,
                  explanation: "Swapping pushes the larger element toward the end.",
                },
              ],
            },
            activities: [
              {
                id: "act-std10-l2-code",
                orderIndex: 1,
                type: "C_CODING",
                title: "Linear Search in Array",
                prompt: "Read 5 ints, then read target. Print the 0-based index of target, or -1 if not found.",
                xpReward: 90,
                coinReward: 45,
                payloadJson: cCodingPayload(
                  '#include <stdio.h>\n\nint main() {\n    int a[5], target, idx = -1;\n    for (int i = 0; i < 5; i++) scanf("%d", &a[i]);\n    scanf("%d", &target);\n    // search and print idx\n    printf("%d\\n", idx);\n    return 0;\n}\n',
                  "Check if (a[i] == target) { idx = i; break; }",
                  [
                    { stdin: "10 20 30 40 50\n30", expectedOutput: "2", description: "30 is at index 2" },
                    { stdin: "10 20 30 40 50\n99", expectedOutput: "-1", description: "99 not found" },
                  ]
                ),
              },
            ],
          },
        ],
      },
    ],
  },
];

export function getAllSeedLessons(): Array<SeedLesson & { standardGrade: number; levelId: string }> {
  const list: Array<SeedLesson & { standardGrade: number; levelId: string }> = [];
  for (const track of CURRICULUM_SEED) {
    for (const lvl of track.levels) {
      for (const lesson of lvl.lessons) {
        list.push({ ...lesson, standardGrade: track.standardGrade, levelId: lvl.id });
      }
    }
  }
  return list;
}

