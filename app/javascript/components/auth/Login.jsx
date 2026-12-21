import React, { useState } from "react"
import { useForm } from "react-hook-form"
import { useLocation, useNavigate, Link } from "react-router-dom"
import { useToast } from "@/hooks/use-toast"
import { post } from "@rails/request.js"
import useAuthStore from "@/stores/authStore"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Mail, Lock, LogIn } from "lucide-react"
import {
  clearSignInReturnPath,
  safeSignInReturnPath,
  signInReturnPath,
} from "@/lib/sign-in-return-path"

export default function Login() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = signInReturnPath(location)
  const { toast } = useToast()
  const { setSession, updateCsrfToken } = useAuthStore()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm()

  const onSubmit = async (data) => {
    setIsSubmitting(true)
    try {
      const response = await post("/users/sign_in", {
        responseKind: "json",
        body: JSON.stringify({
          return_to: returnPath === "/" ? undefined : returnPath,
          user: {
            email: data.email,
            password: data.password,
          },
        }),
      })

      const newCsrfToken = response.headers.get("X-CSRF-Token")
      if (newCsrfToken) updateCsrfToken(newCsrfToken)

      if (response.ok) {
        const result = await response.json
        setSession(result.user, result.session_token)
        toast({
          title: "Signed in",
          description: "Welcome back to Kulture Media Africa.",
        })
        clearSignInReturnPath()
        const target =
          safeSignInReturnPath(result.redirect_to) ||
          safeSignInReturnPath(returnPath) ||
          (result.user?.can_manage_catalogue || result.user?.is_admin ? "/admin" : "/")
        navigate(target, { replace: true })
      } else {
        toast({
          title: "Sign-in failed",
          description: "Invalid email or password.",
          variant: "destructive",
        })
      }
    } catch {
      toast({
        title: "Sign-in failed",
        description: "Unable to sign in right now. Please try again.",
        variant: "destructive",
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-[80vh] flex items-center justify-center bg-[#faf8f3] px-5 py-16 text-[#0a0a08]">
      <div className="w-full max-w-md border border-[#d9d3c6] bg-white p-8 sm:p-10">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Kulture Media Africa"
            className="h-10 w-10 rounded-md bg-[#0a0a08] object-contain p-0.5"
          />
          <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[#9a7938]">
            Kulture Media Africa
          </p>
        </div>
        <h1 className="mt-4 font-serif text-4xl leading-tight">Sign in</h1>
        <p className="mt-2 text-sm leading-6 text-[#5e5a50]">
          Access your listener library, artist workspace, or the editorial Catalogue Desk.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5">
          <div>
            <Label htmlFor="email" className="text-xs uppercase tracking-[0.14em] text-[#5e5a50]">
              Email address
            </Label>
            <div className="relative mt-2">
              <Input
                id="email"
                type="email"
                autoComplete="email"
                className="rounded-none border-[#d9d3c6] pl-10 text-[#0a0a08] focus-visible:ring-[#9a7938]"
                {...register("email", {
                  required: "Email address is required.",
                  pattern: {
                    value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                    message: "Enter a valid email address.",
                  },
                })}
              />
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d8575]" />
            </div>
            {errors.email && (
              <p className="mt-1.5 text-xs text-red-700">{errors.email.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="password" className="text-xs uppercase tracking-[0.14em] text-[#5e5a50]">
              Password
            </Label>
            <div className="relative mt-2">
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                className="rounded-none border-[#d9d3c6] pl-10 text-[#0a0a08] focus-visible:ring-[#9a7938]"
                {...register("password", {
                  required: "Password is required.",
                })}
              />
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8d8575]" />
            </div>
            {errors.password && (
              <p className="mt-1.5 text-xs text-red-700">{errors.password.message}</p>
            )}
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-none bg-[#0a0a08] py-5 text-xs font-medium uppercase tracking-[0.18em] text-[#faf8f3] hover:bg-[#9a7938]"
          >
            <LogIn className="mr-2 h-4 w-4" />
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="mt-6 flex items-center justify-between border-t border-[#d9d3c6] pt-5 text-xs text-[#6a655a]">
          <Link to="/forgot-password" className="hover:text-[#0a0a08] hover:underline">
            Forgot password?
          </Link>
          <Link to="/users/sign_up" className="text-[#9a7938] hover:underline">
            Create an account
          </Link>
        </div>
      </div>
    </main>
  )
}
