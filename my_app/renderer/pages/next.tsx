import React from 'react'
import Head from 'next/head'
import Link from 'next/link'
import Image from 'next/image'

export default function NextPage() {
  return (
    <div>
      hello next page
      <Link href={'/home'}>go back</Link>
    </div>
  )
}
