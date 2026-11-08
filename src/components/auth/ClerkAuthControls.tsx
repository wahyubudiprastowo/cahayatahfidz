import { Show, SignInButton, SignUpButton, UserButton } from '@clerk/react';

export function ClerkAuthControls() {
  return (
    <div className="flex items-center gap-1.5">
      <Show when="signed-out">
        <SignInButton mode="modal">
          <button type="button" className="inline-flex min-h-11 items-center px-2.5 py-1.5 rounded-xl border border-[#C9E1ED] bg-white text-[#164C68] text-xs font-black hover:border-[#08B9EF]">
            Masuk
          </button>
        </SignInButton>
        <SignUpButton mode="modal">
          <button type="button" className="hidden sm:inline-flex min-h-11 items-center px-2.5 py-1.5 rounded-xl bg-[#08B9EF] text-white text-xs font-black hover:bg-cyan-600">
            Daftar
          </button>
        </SignUpButton>
      </Show>
      <Show when="signed-in">
        <UserButton />
      </Show>
    </div>
  );
}
