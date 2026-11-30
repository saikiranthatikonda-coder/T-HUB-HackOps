import { redirect } from 'next/navigation'

/** Registration now lives at /join, with a door for companies and one for solvers. */
export default function RegisterPage() {
  redirect('/join?as=solver')
}
