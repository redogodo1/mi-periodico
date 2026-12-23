"use client";

import { Component, type ReactNode } from "react";

/** Keeps an experiment that fails to draw from taking the newspaper, and its own switch, down with it. */
export class ExperimentBoundary extends Component<{ fallback?: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Experiment failed to draw:", error);
  }

  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children;
  }
}
