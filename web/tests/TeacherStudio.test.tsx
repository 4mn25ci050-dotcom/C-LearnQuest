import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { GradeTrackDto } from "@clearnquest/shared-contracts";
import { api } from "../src/api/client";
import { TeacherDashboardPage } from "../src/pages/TeacherDashboardPage";

vi.mock("../src/context/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "user-teacher-sharma",
      email: "sharma@clearnquest.school",
      username: "sharma",
      fullName: "Priya Sharma",
      role: "TEACHER",
      teacherProfile: {
        id: "teacher-1",
        userId: "user-teacher-sharma",
        schoolName: "Sunrise Public School",
        subjectFocus: "C Programming",
      },
    },
    loading: false,
    login: vi.fn(),
    register: vi.fn(),
    refreshUser: vi.fn(),
    logout: vi.fn(),
  }),
}));

function makeTracks(): GradeTrackDto[] {
  return [
    {
      id: "track-std6",
      standardGrade: 6,
      title: "Class 6 — Explorer Coders",
      tierName: "Explorer",
      accentColor: "#0ea5e9",
      levels: [
        {
          id: "lvl-std6-1",
          gradeTrackId: "track-std6",
          orderIndex: 1,
          title: "Memory Boxes & Math",
          description: "Variables and operators",
          icon: "🧭",
          lessons: [
            {
              id: "std6-l1",
              levelId: "lvl-std6-1",
              orderIndex: 1,
              title: "Variables and Data Types",
              summary: "Use int, float, and char.",
              difficulty: "BEGINNER",
              estimatedMinutes: 15,
              videoUrl: null,
              notesMarkdown: "### Variables",
              examples: [],
              keyTakeaways: [],
              xpReward: 60,
              coinReward: 25,
              syncSeq: 4,
              unlocked: true,
              completed: false,
              topicTestPassed: false,
              bestTestScore: null,
              topicTest: {
                id: "test-std6-l1",
                lessonId: "std6-l1",
                title: "Variables & Data Types Test",
                passPercent: 70,
                questions: [
                  {
                    id: "q-6-1-1",
                    prompt: "Which data type stores whole numbers?",
                    options: ["char", "int", "float"],
                    correctIndex: 1,
                    explanation: "int stores integers.",
                  },
                ],
              },
              activities: [],
            },
          ],
        },
      ],
    },
  ];
}

describe("Teacher Lesson & Quiz Studio", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function setupMocks() {
    const tracks = makeTracks();
    vi.spyOn(api, "getTeacherOverview").mockResolvedValue({
      stats: { totalClasses: 1, totalStudents: 2, activeAssignments: 0, offlineSyncedSessions: 0, averageXp: 100 },
      classes: [{ id: "class-6a", name: "Class 6A", joinCode: "CLQ-6A", standardGrade: 6, studentCount: 2, assignmentCount: 0 }],
      recentSyncs: [],
    });
    vi.spyOn(api, "getTeacherStudents").mockResolvedValue({ students: [] });
    vi.spyOn(api, "getTeacherAssignments").mockResolvedValue({ assignments: [] });
    vi.spyOn(api, "getCurriculum").mockImplementation(async () => ({
      tracks: structuredClone(tracks),
    }));
    return tracks;
  }

  function renderStudio() {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <TeacherDashboardPage />
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: /Lesson & Quiz Studio/i }));
  }

  it("displays existing quiz questions, preserves them when saving a new question, shows loading and inline success", async () => {
    const tracks = setupMocks();

    let resolveQuiz!: (val: { topicTest: NonNullable<GradeTrackDto["levels"][number]["lessons"][number]["topicTest"]> }) => void;
    const quizSpy = vi.spyOn(api, "createOrUpdateQuiz").mockImplementation(
      (payload) =>
        new Promise((resolve) => {
          resolveQuiz = (res) => {
            tracks[0].levels[0].lessons[0].topicTest = res.topicTest;
            resolve(res);
          };
          void payload;
        })
    );

    renderStudio();

    expect(await screen.findByText("Saved Quiz: Variables & Data Types Test")).toBeInTheDocument();
    expect(screen.getByText(/1\. Which data type stores whole numbers\?/i)).toBeInTheDocument();
    expect(screen.getByText("Published Lessons (1)")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Question Prompt"), {
      target: { value: "Which specifier prints a float?" },
    });
    fireEvent.change(screen.getByLabelText("Option A"), { target: { value: "%d" } });
    fireEvent.change(screen.getByLabelText("Option B"), { target: { value: "%f" } });
    fireEvent.change(screen.getByLabelText("Option C"), { target: { value: "%c" } });
    fireEvent.change(screen.getByLabelText("Correct Answer"), { target: { value: "1" } });

    fireEvent.click(screen.getByRole("button", { name: "Save Quiz Question" }));

    expect(screen.getByRole("button", { name: "Saving Quiz Question..." })).toBeDisabled();

    expect(quizSpy).toHaveBeenCalledTimes(1);
    const sent = quizSpy.mock.calls[0][0];
    expect(sent.questions).toHaveLength(2);
    expect(sent.questions[0].id).toBe("q-6-1-1");
    expect(sent.questions[1].prompt).toBe("Which specifier prints a float?");
    expect(sent.questions[1].correctIndex).toBe(1);

    resolveQuiz({
      topicTest: {
        id: "test-std6-l1",
        lessonId: "std6-l1",
        title: sent.title,
        passPercent: 70,
        questions: sent.questions,
      },
    });

    expect(await screen.findByRole("status")).toHaveTextContent(/2 total questions/i);
    expect(await screen.findByText(/2\. Which specifier prints a float\?/i)).toBeInTheDocument();
  });

  it("shows inline error below Save Quiz Question when save fails and updates Published Lessons on lesson creation", async () => {
    const tracks = setupMocks();

    vi.spyOn(api, "createOrUpdateQuiz").mockRejectedValue(new Error("Quiz title must be at least 3 characters."));
    vi.spyOn(api, "createLesson").mockImplementation(async (input) => {
      const created = {
        id: "custom-new-1",
        levelId: input.levelId,
        orderIndex: 2,
        title: input.title,
        summary: input.summary,
        difficulty: "BEGINNER" as const,
        estimatedMinutes: 15,
        videoUrl: null,
        notesMarkdown: input.notesMarkdown,
        examples: [],
        keyTakeaways: [],
        xpReward: 60,
        coinReward: 25,
        syncSeq: 99,
        unlocked: true,
        completed: false,
        topicTestPassed: false,
        bestTestScore: null,
        topicTest: null,
        activities: [],
      };
      tracks[0].levels[0].lessons.push(created);
      return { lesson: created };
    });

    renderStudio();
    await screen.findByText("Published Lessons (1)");

    // Quiz error appears inline
    fireEvent.change(screen.getByLabelText("Question Prompt"), { target: { value: "Test prompt?" } });
    fireEvent.change(screen.getByLabelText("Option A"), { target: { value: "A" } });
    fireEvent.change(screen.getByLabelText("Option B"), { target: { value: "B" } });
    fireEvent.change(screen.getByLabelText("Option C"), { target: { value: "C" } });
    fireEvent.click(screen.getByRole("button", { name: "Save Quiz Question" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Quiz title must be at least 3 characters.");

    // Create a new lesson and verify Published Lessons updates
    fireEvent.change(screen.getByLabelText("Lesson Title"), { target: { value: "Type Casting Basics" } });
    fireEvent.change(screen.getByLabelText("Short Summary"), { target: { value: "Convert int to float safely." } });
    fireEvent.click(screen.getByRole("button", { name: "Save New Lesson" }));

    await waitFor(() => {
      expect(screen.getByText("Published Lessons (2)")).toBeInTheDocument();
      expect(screen.getByText("Type Casting Basics")).toBeInTheDocument();
    });
  });
});

